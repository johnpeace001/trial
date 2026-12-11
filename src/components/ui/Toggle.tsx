interface ToggleProps {
  checked: boolean
  onChange(next: boolean): void
  label: string
  disabled?: boolean
  id?: string
}

export function Toggle({ checked, onChange, label, disabled, id }: ToggleProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors duration-300 ease-gentle disabled:opacity-40 ${
        checked ? 'bg-botanical' : 'bg-botanical/18'
      }`}
    >
      <span
        className={`absolute top-[3px] h-6 w-6 rounded-full bg-porcelain shadow-[0_2px_6px_rgba(44,53,46,0.25)] transition-transform duration-300 ease-gentle ${
          checked ? 'translate-x-[25px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  )
}

interface SettingRowProps {
  title: string
  description?: string
  children?: React.ReactNode
  icon?: React.ReactNode
}

export function SettingRow({ title, description, children, icon }: SettingRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-4">
      <div className="flex min-w-0 flex-1 gap-3">
        {icon && (
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sage-mist text-botanical">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[14px] font-medium text-ink">{title}</p>
          {description && (
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-soft">{description}</p>
          )}
        </div>
      </div>
      {children && <div className="shrink-0 pt-0.5">{children}</div>}
    </div>
  )
}
