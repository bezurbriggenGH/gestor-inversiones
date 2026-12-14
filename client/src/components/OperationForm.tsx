import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type OperationType } from '../api';
import { DATA_KEYS } from '../hooks';
import { money, num, todayIso } from '../format';
import { Button, ErrorBox, Field, Modal, inputCls } from './ui';

export interface OperationPrefill {
  date?: string;
  quantity?: number;
  price?: number;
  fees?: number;
}

const TITLES: Record<OperationType, string> = { COMPRA: 'compra', VENTA: 'venta', DIVIDENDO: 'dividendo' };

/**
 * Un número como lo escribe una persona: "10" o "1500.50". Vacío → null; cualquier otra cosa → NaN.
 * Number() a secas acepta "1e2" (100) o "-5", y como se convertía acá, la regla del servidor contra "1e5"
 * nunca llegaba a aplicarse (es la misma regla: plainNumber en routes.ts).
 */
function readNumber(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

export function OperationForm({
  ticker,
  type,
  holding,
  prefill,
  editId,
  notice,
  onClose,
}: {
  ticker: string;
  type: OperationType;
  holding: number;
  prefill?: OperationPrefill;
  /** Para corregir una operación ya cargada: se guardan fecha, cantidad, precio y comisiones. */
  editId?: number;
  /** Aclaración arriba del formulario */
  notice?: string;
  onClose: () => void;
}) {
  const isDividend = type === 'DIVIDENDO';
  const editing = editId != null;
  // Al corregir, cuánto tenías depende de la fecha: lo controla el servidor con todas tus operaciones
  const isSell = type === 'VENTA' && !editing;
  const [date, setDate] = useState(prefill?.date ?? todayIso());
  const [quantity, setQuantity] = useState(prefill?.quantity != null ? String(prefill.quantity) : isDividend ? String(holding || '') : '');
  const [price, setPrice] = useState(prefill?.price != null ? String(prefill.price) : '');
  const [priceTouched, setPriceTouched] = useState(isDividend || prefill?.price != null);
  const [fees, setFees] = useState(prefill?.fees != null ? String(Math.round(prefill.fees * 100) / 100) : '');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const qc = useQueryClient();

  // Sugiere el precio de cierre de la fecha elegida (se puede cambiar)
  const closeAt = useQuery({
    queryKey: ['price', ticker, date],
    queryFn: () => api.priceAt(ticker, date),
    enabled: !isDividend && /^\d{4}-\d{2}-\d{2}$/.test(date),
    retry: false,
  });
  useEffect(() => {
    if (closeAt.data && !priceTouched) setPrice(String(closeAt.data.close));
  }, [closeAt.data, priceTouched]);

  const save = useMutation({
    mutationFn: async () => {
      const amounts = { date, quantity: q!, price: p!, fees: f ?? 0 };
      if (editId != null) await api.updateOperation(editId, amounts);
      else await api.addOperation(ticker, { type, ...amounts, note_title: title, note_body: body, note_link: link });
    },
    onSuccess: () => {
      DATA_KEYS.forEach((queryKey) => qc.invalidateQueries({ queryKey }));
      onClose();
    },
  });

  const q = readNumber(quantity);
  const p = readNumber(price);
  const f = readNumber(fees);
  // Por qué todavía no se puede registrar. Antes el botón se apagaba sin decirlo, y con una cantidad en 0 o
  // negativa el total mostraba "−$149.700".
  const problem =
    q !== null && Number.isNaN(q)
      ? 'La cantidad tiene que ser un número entero, sin letras ni signos.'
      : q !== null && q <= 0
        ? 'La cantidad tiene que ser mayor a 0.'
        : q !== null && !Number.isInteger(q)
          ? 'La cantidad tiene que ser un número entero: no se operan fracciones de acciones.'
          : p !== null && Number.isNaN(p)
            ? 'El precio tiene que ser un número, sin letras ni signos (por ejemplo 1500.50).'
            : p !== null && p <= 0
              ? 'El precio tiene que ser mayor a 0.'
              : f !== null && Number.isNaN(f)
                ? 'Las comisiones tienen que ser un número, sin letras ni signos (o dejalas vacías).'
                : null;
  const missing = q === null || p === null;
  const valid = !problem && !missing;
  const total = valid ? (type === 'COMPRA' ? q! * p! + (f ?? 0) : q! * p! - (f ?? 0)) : null;
  const tooMany = isSell && valid && q! > holding;
  // Compras y ventas solo se hacen de lunes a viernes (los dividendos los acredita el broker cualquier día)
  const weekend = !isDividend && /^\d{4}-\d{2}-\d{2}$/.test(date) && [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
  // Más del doble o menos de la mitad del cierre de ese día: casi seguro un cero de más o de menos
  const close = closeAt.data?.close ?? 0;
  const farFromClose = !isDividend && close > 0 && valid && (p! > close * 2 || p! < close / 2);

  return (
    <Modal title={`${editing ? 'Corregir' : 'Registrar'} ${TITLES[type]} de ${ticker}`} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {notice && <p className="rounded-lg bg-bg px-4 py-3 text-xs text-muted">{notice}</p>}
        <div className="grid grid-cols-2 gap-4">
          <Field label={isDividend ? 'Fecha de pago' : 'Fecha'}>
            <input type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} required />
          </Field>
          <Field label={isDividend ? 'Acciones que tenías' : 'Cantidad'} hint={isSell ? `Tenés ${num(holding)}` : undefined}>
            <input
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={inputCls}
              required
              autoFocus={!isDividend}
            />
          </Field>
          <Field
            label={isDividend ? 'Dividendo por acción (ARS)' : 'Precio unitario (ARS)'}
            hint={
              !isDividend && closeAt.data
                ? `Cierre del ${closeAt.data.date.split('-').reverse().join('/')}: ${money(closeAt.data.close, 'ARS')}`
                : undefined
            }
          >
            <input
              type="number"
              min="0"
              step="any"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                setPriceTouched(true);
              }}
              className={inputCls}
              required
              autoFocus={isDividend}
            />
          </Field>
          <Field
            label={isDividend ? 'Retenciones (ARS)' : 'Comisiones (ARS)'}
            hint={isDividend ? 'Impuestos retenidos. Para CEDEARs suele ser 30%.' : 'Opcional. Suman al costo o restan a lo cobrado.'}
          >
            <input type="number" min="0" step="any" value={fees} onChange={(e) => setFees(e.target.value)} className={inputCls} placeholder="0" />
          </Field>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-bg px-4 py-3 text-sm">
          <span className="text-muted">{type === 'COMPRA' ? 'Total a pagar' : isDividend ? 'Total cobrado (neto)' : 'Total a cobrar'}</span>
          <span className="tabular font-semibold">{total == null ? '—' : money(total, 'ARS')}</span>
        </div>
        {problem && <p className="text-xs text-down">{problem}</p>}
        {tooMany && <p className="text-xs text-down">No podés vender más de lo que tenés.</p>}
        {/* Avisos que no frenan: puede ser un error de tipeo, pero también algo real */}
        {weekend && <p className="text-xs text-[#c9ab6a]">Esa fecha cae en fin de semana y BYMA no opera: revisá que sea la del día de la operación.</p>}
        {farFromClose && (
          <p className="text-xs text-[#c9ab6a]">
            El precio está muy lejos del cierre de ese día ({money(closeAt.data!.close, 'ARS')}): revisá que no falte o sobre un cero.
          </p>
        )}

        {!isDividend && !editing && (
          <details className="rounded-lg border border-line p-3" open>
            <summary className="cursor-pointer text-sm text-muted">Justificación (opcional, alimenta tu Diario de decisiones)</summary>
            <div className="mt-3 flex flex-col gap-3">
              <Field label="Título">
                <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Ej: Despidos masivos" />
              </Field>
              <Field label="¿Por qué tomaste esta decisión?">
                <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} className={inputCls} />
              </Field>
              <Field label="Link de referencia">
                <input type="url" value={link} onChange={(e) => setLink(e.target.value)} className={inputCls} placeholder="https://…" />
              </Field>
            </div>
          </details>
        )}

        <ErrorBox error={save.error} />
        {missing && !problem && <p className="text-xs text-muted">Completá la cantidad y el precio para registrar.</p>}
        <Button type="submit" variant="primary" disabled={save.isPending || tooMany || !valid}>
          {save.isPending ? 'Guardando…' : editing ? 'Guardar cambios' : `Registrar ${TITLES[type]}`}
        </Button>
      </form>
    </Modal>
  );
}
