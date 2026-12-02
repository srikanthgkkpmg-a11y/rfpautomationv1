import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

type IconName =
  | "account"
  | "add"
  | "check"
  | "chevron-left"
  | "chevron-right"
  | "close"
  | "edit"
  | "info"
  | "mail"
  | "search"
  | "settings"
  | "star";

export function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    account: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    add: <><path d="M12 5v14M5 12h14" /></>,
    check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    "chevron-left": <path d="m15 18-6-6 6-6" />,
    "chevron-right": <path d="m9 18 6-6-6-6" />,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    edit: <><path d="m4 20 4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" /><path d="m14.5 6.5 3 3" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="ui-icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  label?: string;
  variant?: "primary" | "secondary" | "tertiary" | "text";
  size?: "small" | "xsmall";
  icon?: ReactNode;
  iconOnly?: boolean;
  children?: ReactNode;
};

export function Button({ label, variant = "secondary", size = "small", icon, iconOnly, className, children, ...props }: ButtonProps) {
  const classes = ["ui-button", `ui-button-${variant}`, `ui-button-${size}`, iconOnly ? "ui-button-icon-only" : "", className ?? ""].filter(Boolean).join(" ");
  return <button {...props} type={props.type ?? "button"} className={classes} aria-label={props["aria-label"] ?? (iconOnly ? label : undefined)}>{icon}{label ?? children}</button>;
}

export function Avatar({ size = 32, label, background }: { size?: number; label: string; background?: "secondary" }) {
  return <span className={`ui-avatar${background === "secondary" ? " ui-avatar-secondary" : ""}`} style={{ width: size, height: size }} role="img" aria-label={label}>{label}</span>;
}

export function Switch({ size = "small", checked, onCheckedChange, ...props }: {
  size?: "small";
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  "aria-label"?: string;
}) {
  return <input {...props} className={`ui-switch ui-switch-${size}`} type="checkbox" role="switch" checked={checked} onChange={(event) => onCheckedChange(event.target.checked)} />;
}

export function GlobalNotification({ title, message, subtitle, variant = "primary", onDismiss }: {
  type?: "toast";
  title: string;
  message: string;
  subtitle?: string;
  variant?: string;
  onDismiss: () => void;
}) {
  return (
    <div className={`ui-notification ui-notification-${variant}`} role="status">
      <div><strong>{title || message}</strong>{subtitle && <div className="small">{subtitle}</div>}</div>
      <Button variant="text" size="xsmall" iconOnly icon={<Icon name="close" />} aria-label="Dismiss notification" onClick={onDismiss} />
    </div>
  );
}

export function Tag({ label, status, selected, onClick }: {
  label: string;
  status?: "success" | "warning" | "error";
  selected?: boolean;
  onClick?: () => void;
}) {
  const className = `ui-tag${status ? ` ui-tag-${status}` : ""}${selected ? " ui-tag-selected" : ""}`;
  return onClick
    ? <button type="button" className={className} aria-pressed={selected} onClick={onClick}>{label}</button>
    : <span className={className}>{label}</span>;
}

export function TextField({ label, value, onChange, placeholder, type = "text", autoComplete }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: "text" | "password";
  autoComplete?: string;
}) {
  const id = useId();
  return <label className="ui-field" htmlFor={id}><span>{label}</span><input id={id} type={type} autoComplete={autoComplete} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} /></label>;
}

export function TextArea({ label, value, onChange, rows = 4, resize, placeholder }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  resize?: "none";
  placeholder?: string;
}) {
  const id = useId();
  return <label className="ui-field" htmlFor={id}><span>{label}</span><textarea id={id} rows={rows} value={value} placeholder={placeholder} style={resize === "none" ? { resize: "none" } : undefined} onChange={(event) => onChange(event.target.value)} /></label>;
}

export function Tabs({ tabs, activeKey, onChange }: {
  tabs: { key: string; label: string }[];
  activeKey: string;
  onChange: (key: string) => void;
}) {
  return <div className="ui-tabs" role="tablist">{tabs.map((tab) => <button key={tab.key} type="button" role="tab" aria-selected={activeKey === tab.key} className={activeKey === tab.key ? "active" : ""} onClick={() => onChange(tab.key)}>{tab.label}</button>)}</div>;
}

export function Accordion({ items }: { mode?: "multiple"; items: { key: string; label: string; supportParagraph?: string; content: ReactNode }[] }) {
  return <div className="ui-accordion">{items.map((item) => <details key={item.key}><summary>{item.label}{item.supportParagraph && <span className="small muted">{item.supportParagraph}</span>}</summary><div className="ui-accordion-content">{item.content}</div></details>)}</div>;
}

export function CircularProgress({ value, label, indeterminate }: { value?: number; label?: string; indeterminate?: boolean }) {
  const percentage = Math.max(0, Math.min(100, value ?? 0));
  const ringLabel = label?.endsWith("%") ? label : value == null ? "…" : `${percentage}%`;
  const caption = label && label !== ringLabel ? label : undefined;
  return (
    <div className={`ui-progress-circle${indeterminate ? " ui-progress-indeterminate" : ""}`} role="progressbar" aria-label={caption ?? label ?? "Progress"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={indeterminate || value == null ? undefined : percentage}>
      <span className="ui-progress-ring" style={!indeterminate ? { background: `conic-gradient(var(--vg-crimson) ${percentage}%, var(--vg-border) 0)` } : undefined} aria-hidden="true"><span>{ringLabel}</span></span>
      {caption && <span className="small">{caption}</span>}
    </div>
  );
}

export function ProgressBar({ value, label, showValue }: { value: number; label: string; showValue?: boolean }) {
  return <div className="ui-progress-bar"><div className="row between"><span className="small">{label}</span>{showValue && <span className="tiny muted">{value}%</span>}</div><progress max={100} value={value} aria-label={label} /></div>;
}

export function ProgressSteps({ currentStep, onStepClick, steps }: {
  currentStep: number;
  onStepClick: (step: number) => void;
  steps: { label: string; status: string }[];
}) {
  return <ol className="ui-progress-steps">{steps.map((step, index) => <li key={step.label} className={step.status}><button type="button" aria-current={index === currentStep ? "step" : undefined} onClick={() => onStepClick(index)}><span className="ui-step-number">{index < currentStep ? "✓" : index + 1}</span><span>{step.label}</span></button></li>)}</ol>;
}

export interface TableColumn<T> {
  key: string;
  header: string;
  render?: (value: unknown, row: T) => ReactNode;
}

export function Table<T extends object>({ columns, rows, rowKey, striped }: {
  columns: TableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  striped?: boolean;
}) {
  return <div className="ui-table-wrap"><table className={striped ? "ui-table ui-table-striped" : "ui-table"}><thead><tr>{columns.map((column) => <th key={column.key} scope="col">{column.header}</th>)}</tr></thead><tbody>
    {rows.map((row) => <tr key={rowKey(row)}>{columns.map((column) => {
      const value = Reflect.get(row, column.key);
      return <td key={column.key}>{column.render ? column.render(value, row) : value == null ? "" : String(value)}</td>;
    })}</tr>)}
  </tbody></table></div>;
}

export function SelectDropdown({ label, items, selectedIds, onSelectionChange, disabled }: {
  label: string;
  items: { id: string; label: string }[];
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return <label className="ui-field ui-select-field" htmlFor={id}><span>{label}</span><select id={id} disabled={disabled} value={selectedIds?.[0] ?? ""} onChange={(event) => onSelectionChange?.([event.target.value])}>{items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>;
}

export function Drawer({ open, onClose, title, position = "right", children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  position?: "left" | "right";
  children?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={dialogRef} className={`ui-drawer ui-drawer-${position}`} aria-label={title}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="ui-drawer-heading"><h2 className="h-section">{title}</h2><Button variant="text" iconOnly icon={<Icon name="close" />} aria-label="Close panel" onClick={onClose} /></div>
    {children}
  </dialog>;
}

export function Tooltip({ label, description }: { label?: string; description: string; variant?: string; placement?: string }) {
  const accessibleText = [label, description].filter(Boolean).join(". ");
  return <button type="button" className="ui-tooltip-trigger" aria-label={accessibleText} title={accessibleText}><Icon name="info" /></button>;
}

export function AnimatedCount({ value, format = (number: number) => Math.round(number).toLocaleString() }: { value: number; format?: (value: number) => string }) {
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{format(value)}</span>;
}
