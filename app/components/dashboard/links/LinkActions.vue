<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { DashboardLink } from '@/types/dashboard-links'
import { Copy, CopyCheck, Ellipsis, Eraser, Link as LinkIcon, QrCode, SquarePen, UserCog } from '@lucide/vue'
import { useClipboard, useMediaQuery } from '@vueuse/core'
import { toast } from 'vue-sonner'

const props = defineProps<{
  link: DashboardLink
  shortLink: string
  icon: string
  showOwnerControls: boolean
}>()

type LinkDialog = 'qr' | 'edit' | 'delete' | 'owner'

const { t } = useI18n()
const isDesktop = useMediaQuery('(min-width: 640px)')
const { copy, copied } = useClipboard({ copiedDuring: 400 })
const actionsTriggerRef = useTemplateRef<ComponentPublicInstance>('actionsTrigger')
const menuOpen = shallowRef(false)
const dialog = shallowRef<{ name: LinkDialog, phase: 'pending' | 'open' }>()
const openDialogName = computed(() => dialog.value?.phase === 'open' ? dialog.value.name : undefined)

function copyLink() {
  copy(props.shortLink)
  toast(t('links.copy_success'))
}

async function openDialog(name: LinkDialog) {
  const pending = { name, phase: 'pending' } as const
  dialog.value = pending
  menuOpen.value = false
  await nextTick()
  if (dialog.value === pending)
    dialog.value = { name, phase: 'open' }
}

function updateDialog(name: LinkDialog, open: boolean) {
  if (!open && dialog.value?.name === name)
    dialog.value = undefined
}

function handleMenuCloseAutoFocus(event: Event) {
  if (dialog.value)
    event.preventDefault()
}

function handleDialogCloseAutoFocus(event: Event) {
  event.preventDefault()
  nextTick(() => {
    const element = actionsTriggerRef.value?.$el
    if (element instanceof HTMLElement && element.isConnected) {
      element.focus({ preventScroll: true })
      return
    }

    const fallback = document.querySelector('[data-link-actions-trigger]')
    if (fallback instanceof HTMLElement && fallback.isConnected) {
      fallback.focus()
      return
    }

    const searchTrigger = document.querySelector('[data-link-search-trigger]')
    if (searchTrigger instanceof HTMLElement && searchTrigger.isConnected)
      searchTrigger.focus()
  })
}
</script>

<template>
  <div
    class="
      relative z-20 flex shrink-0 items-center justify-end gap-1
      sm:gap-0
    "
  >
    <Tooltip>
      <TooltipTrigger as-child>
        <Button
          variant="ghost"
          :size="isDesktop ? 'icon' : 'icon-lg'"
          :aria-label="copied ? $t('links.copy_success') : shortLink"
          @click="copyLink"
        >
          <CopyCheck v-if="copied" aria-hidden="true" class="size-4" />
          <Copy v-else aria-hidden="true" class="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{{ $t('links.copy_short_link') }}</TooltipContent>
    </Tooltip>

    <Tooltip>
      <TooltipTrigger as-child>
        <Button as-child variant="ghost" :size="isDesktop ? 'icon' : 'icon-lg'">
          <a
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="link.url"
          >
            <LinkIcon aria-hidden="true" />
          </a>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{{ $t('links.open_target_url') }}</TooltipContent>
    </Tooltip>

    <Tooltip v-if="isDesktop">
      <TooltipTrigger as-child>
        <span class="inline-flex">
          <Popover>
            <PopoverTrigger as-child>
              <Button
                variant="ghost"
                size="icon"
                :aria-label="$t('links.download_qr_code')"
              >
                <QrCode aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent>
              <DashboardLinksQRCode
                :data="shortLink"
                :image="icon"
              />
            </PopoverContent>
          </Popover>
        </span>
      </TooltipTrigger>
      <TooltipContent>{{ $t('links.download_qr_code') }}</TooltipContent>
    </Tooltip>

    <Tooltip>
      <TooltipTrigger as-child>
        <span class="inline-flex">
          <DropdownMenu v-model:open="menuOpen">
            <DropdownMenuTrigger as-child>
              <Button
                ref="actionsTrigger"
                data-link-actions-trigger
                variant="ghost"
                :size="isDesktop ? 'icon' : 'icon-lg'"
                :aria-label="$t('links.more_actions')"
              >
                <Ellipsis aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              :hide-when-detached="false"
              @close-auto-focus="handleMenuCloseAutoFocus"
            >
              <DropdownMenuItem
                v-if="!isDesktop"
                @select.prevent="openDialog('qr')"
              >
                <QrCode aria-hidden="true" />
                {{ $t('links.download_qr_code') }}
              </DropdownMenuItem>

              <DropdownMenuItem
                @select.prevent="openDialog('edit')"
              >
                <SquarePen aria-hidden="true" />
                {{ $t('common.edit') }}
              </DropdownMenuItem>

              <DropdownMenuItem
                v-if="showOwnerControls"
                @select.prevent="openDialog('owner')"
              >
                <UserCog aria-hidden="true" />
                {{ $t('links.owner.reassign') }}
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                variant="destructive"
                @select.prevent="openDialog('delete')"
              >
                <Eraser aria-hidden="true" />
                {{ $t('common.delete') }}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </TooltipTrigger>
      <TooltipContent>{{ $t('links.more_actions') }}</TooltipContent>
    </Tooltip>
  </div>

  <DashboardLinksQRCodeDialog
    :open="openDialogName === 'qr'"
    :data="shortLink"
    :image="icon"
    @update:open="updateDialog('qr', $event)"
    @close-auto-focus="handleDialogCloseAutoFocus"
  />
  <DashboardLinksEditorModal
    :open="openDialogName === 'edit'"
    :link="link"
    @update:open="updateDialog('edit', $event)"
    @close-auto-focus="handleDialogCloseAutoFocus"
  />
  <DashboardLinksDelete
    :open="openDialogName === 'delete'"
    :link="link"
    @update:open="updateDialog('delete', $event)"
    @close-auto-focus="handleDialogCloseAutoFocus"
  />
  <DashboardLinksReassignOwnerModal
    v-if="showOwnerControls"
    :open="openDialogName === 'owner'"
    :link="link"
    @update:open="updateDialog('owner', $event)"
    @close-auto-focus="handleDialogCloseAutoFocus"
  />
</template>
