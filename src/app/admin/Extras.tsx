import type { Product } from '../../lib/adp-data'
import { validateGroup } from '../../lib/bundle'
export function Extras({
  product,
  values,
  catalog,
  onChange,
}: {
  product: Product
  values: Product[]
  catalog: Product[]
  onChange: (p: Product[]) => void
}) {
  return (
    <div className="bar">
      {values.map((x) => (
        <button key={x.id} onClick={() => onChange(values.filter((v) => v.id !== x.id))}>
          {x.label} ×
        </button>
      ))}
      {values.length < 2 && (
        <select
          value=""
          aria-label="添加搭配品"
          onChange={(e) => {
            const x = catalog.find((v) => v.id === e.target.value)
            if (x) onChange([...values, x])
          }}
        >
          <option value="">＋ 添加搭配品</option>
          {catalog
            .filter((x) => x.active !== false && !validateGroup([product, ...values, x]))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
        </select>
      )}
    </div>
  )
}
