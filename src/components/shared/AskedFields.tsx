/** Father's name and address in the enquiry forms of the website. */
import { Field, Input, PlaceInput } from '@/components/ui';
import { ASKED, CUSTOMER_FIELDS, type AskedField } from '@/lib/customer';

const AUTO: Partial<Record<AskedField, string>> = { address: 'street-address', village: 'address-level2', pincode: 'postal-code' };
/** `narrow`: the form stands in a slim box also on a large screen. */
export function AskedFields({ narrow, values, errors, onChange }: { narrow?: boolean; values: Record<AskedField, string>; errors: Partial<Record<AskedField, string>>; onChange: (k: AskedField, v: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4">{ASKED.map((k) => {
      const f = CUSTOMER_FIELDS.find((x) => x.key === k)!;
      const box = { value: values[k], maxLength: f.max, invalid: !!errors[k], autoComplete: AUTO[k] ?? 'off', onChange: (e: { target: { value: string } }) => onChange(k, k === 'pincode' ? e.target.value.replace(/\D/g, '') : e.target.value) };
      return <Field key={k} label={f.label} error={errors[k]} required className={k === 'fatherName' || k === 'address' ? (narrow ? 'col-span-2' : 'col-span-2 sm:col-span-1') : undefined}>{k === 'village' ? <PlaceInput {...box} placeholder="" /> : <Input {...box} inputMode={k === 'pincode' ? 'numeric' : undefined} placeholder={k === 'pincode' ? '6 digits' : undefined} />}</Field>;
    })}</div>
  );
}
