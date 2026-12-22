import type { ComponentProps } from 'react'

import { Badge } from '@/components/ui/badge'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'

export interface FieldSwitchProps {
  id: string
  checked?: boolean
  onCheckedChange: (checked: boolean) => void
  label: string
  description?: string
  badge?: string
  badgeVariant?: ComponentProps<typeof Badge>['variant']
}

export function FieldSwitch({
  id,
  checked = false,
  onCheckedChange,
  label,
  description,
  badge,
  badgeVariant = 'secondary',
}: FieldSwitchProps) {
  const describedByIds: string[] = []
  if (badge) describedByIds.push(`${id}-status`)
  if (description) describedByIds.push(`${id}-description`)

  return (
    <Field orientation="horizontal">
      <FieldContent>
        <div className="flex flex-wrap items-center gap-2">
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          {badge ? (
            <Badge id={`${id}-status`} variant={badgeVariant}>
              {badge}
            </Badge>
          ) : null}
        </div>
        {description ? (
          <FieldDescription id={`${id}-description`}>{description}</FieldDescription>
        ) : null}
      </FieldContent>
      <Switch
        id={id}
        checked={checked}
        aria-describedby={describedByIds.length ? describedByIds.join(' ') : undefined}
        onCheckedChange={onCheckedChange}
      />
    </Field>
  )
}
