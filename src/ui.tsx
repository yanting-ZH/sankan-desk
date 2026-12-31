import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, LoaderCircle, Search, X } from 'lucide-react'
import type { Platform } from './catalog'

export function Logo() {
  return (
    <svg width="37" height="40" viewBox="0 0 40 42" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="brand" x2=".78" y2=".85">
          <stop stopColor="#51C9FF" />
          <stop offset=".52" stopColor="#2975FF" />
          <stop offset="1" stopColor="#2845FE" />
        </linearGradient>
      </defs>
      <path
        fill="url(#brand)"
        d="M17 1C28 5 31 14 29 19c2-1 4-4 4-6 10 11 4 25-9 27-4 .6-9 .6-13-1C-2 32 2 18 10 12c0 4 1 5 2 6 6-6 7-11 5-17Z"
      />
      <path fill="#fff" d="M23 11 10 27h8l-2 11 14-18h-9z" />
    </svg>
  )
}

export function Fire({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size + 1} viewBox="0 0 18 20" aria-hidden="true">
      <path
        fill="#ff6836"
        d="M7 0C14 2 13 8 13 8s2-1 2-3c5 8 1 14-6 14C3 19-2 14 3 6c1 2 2 2 2 2 3-3 3-5 2-8Z"
      />
      <path fill="#ffbb44" d="M9 9c1 4-4 4-3 8 1 3 7 2 7-2 0-2-2-5-4-6Z" />
    </svg>
  )
}
export function Source({ source }: { source: Platform }) {
  if (source === '微博')
    return (
      <svg className="brand-icon" viewBox="0 0 32 32" aria-hidden="true">
        <path
          d="M20 5a9 9 0 0 1 10 9M21 9a5 5 0 0 1 5 5"
          fill="none"
          stroke="#ff9200"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          fill="#ed2435"
          d="M1 21C1 15 13 4 17 7c1 1 1 3 0 5 4-2 10-2 7 3 11 4 0 15-12 14C5 29 1 26 1 21Z"
        />
        <ellipse cx="13" cy="21" rx="9.5" ry="6.3" fill="white" transform="rotate(-12 13 21)" />
        <ellipse cx="13" cy="21" rx="5.1" ry="4.4" fill="#29262a" transform="rotate(-30 13 21)" />
        <circle cx="11" cy="22" r="2" fill="white" />
        <circle cx="14" cy="19" r=".85" fill="white" />
      </svg>
    )
  if (source === '抖音')
    return (
      <svg className="brand-icon" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" fill="#121315" rx="8" />
        {['#25f4ee', '#fe2c55', '#fff'].map((c, i) => (
          <path
            key={c}
            fill={c}
            transform={['translate(-1 -1)', 'translate(1 1)', ''][i]}
            d="M16 5h4a6 6 0 0 0 6 6v4a10 10 0 0 1-6-2v7a7 7 0 1 1-7-7v4a3 3 0 1 0 3 3Z"
          />
        ))}
      </svg>
    )
  if (source === '百度')
    return (
      <svg className="brand-icon" viewBox="0 0 32 32" fill="#354aff" aria-hidden="true">
        <ellipse cx="5" cy="11" rx="3.4" ry="5" transform="rotate(-18 5 11)" />
        <ellipse cx="12.5" cy="6" rx="3.3" ry="5" />
        <ellipse cx="21" cy="6" rx="3.3" ry="5" transform="rotate(16 21 6)" />
        <ellipse cx="28" cy="12" rx="3.3" ry="5" transform="rotate(13 28 12)" />
        <path d="M10 16q6-9 12 0l6 7q4 9-12 6Q-1 32 4 23Z" />
        <text x="16" y="27" fontWeight="900" fontSize="12" textAnchor="middle" fill="#fff">
          du
        </text>
      </svg>
    )
  return (
    <span aria-hidden="true" className={'brand-icon ' + (source === '知乎' ? 'zhihu' : 'redbook')}>
      {source === '知乎' ? '知' : '小红书'}
    </span>
  )
}

export function Spinner({ size = 17 }: { size?: number }) {
  return <LoaderCircle size={size} className="spin" />
}
export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (s: string) => void
  placeholder: string
}) {
  return (
    <label className="search">
      <Search size={17} />
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  icon,
  label,
}: {
  value: T
  options: readonly T[]
  onChange: (v: T) => void
  icon?: ReactNode
  label?: string
}) {
  const [opened, setOpened] = useState(false)
  return (
    <div
      className="dropdown"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpened(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpened(false)
      }}
    >
      <button
        className="dropdown-button"
        aria-expanded={opened}
        aria-label={label}
        onClick={() => setOpened(!opened)}
      >
        {icon}
        {value}
        <ChevronDown size={14} />
      </button>
      {opened && (
        <div className="menu">
          {options.map((o) => (
            <button
              className={value === o ? 'chosen' : ''}
              key={o}
              onClick={() => {
                onChange(o)
                setOpened(false)
              }}
            >
              {o}
              {value === o && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Switch({
  active,
  toggle,
  label,
}: {
  active: boolean
  toggle: () => void
  label: string
}) {
  return (
    <button
      className="switch"
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={label}
      onClick={toggle}
    >
      <span />
    </button>
  )
}

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = ref.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <header>
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon-btn" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
