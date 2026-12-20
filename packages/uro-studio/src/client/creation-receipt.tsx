import type { ComponentType } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { StoredEntry } from '@deepseek-ai/dsh-client-ui-slots'
import { ChevronRight } from 'lucide-react'
import { isCreationReceipt } from '../shared/creation-presentation.js'
import type { CreationNodeData } from './creation.js'
import { useLanguage } from './i18n.js'

type AssistantProps = ChatNodeViewProps<'assistant-step'>
export function registerCreationReceipts(ctx: Context) {
  ctx.slots.inject('conversation.chat.node', () => {
    let previous: StoredEntry | undefined, dispose: (() => void) | undefined
    let wrapper: ComponentType<AssistantProps> | undefined
    const reconcile = () => {
      const entry = ctx.slots.entries('conversation.chat.node').filter(item => item.options.key === 'assistant-step' && item.component !== wrapper)
        .sort((a, b) => (a.options.priority || 0) - (b.options.priority || 0))[0]
      if (entry === previous) return
      dispose?.(); dispose = undefined; previous = entry
      // Delegate rendering unchanged; never take over a renderer with private injected props or child slots.
      if (!entry || entry.inject || entry.children || entry.store || entry.locale !== 'chat') return
      const NativeAssistant = entry.component as ComponentType<AssistantProps>
      wrapper = function CreationReceipt(props: AssistantProps) {
        const en = useLanguage() === 'en'
        const fold = props.useChat(chat => isCreationReceipt({ ...props.node.data, anchorSeq: props.node.anchorSeq },
          chat.nodes.values().filter(node => node.kind === 'uro-creation').map(node => node.data as CreationNodeData)))
        const content = <NativeAssistant {...props}/>
        return fold ? <details className="us-creation-receipt"><summary><ChevronRight aria-hidden/>{en ? 'Submission note' : '提交时的说明'}</summary><div>{content}</div></details> : content
      }
      dispose = ctx.slots.register({ name: 'conversation.chat.node', key: 'assistant-step', locale: 'chat', priority: (entry.options.priority || 0) - 1 }, wrapper)
    }
    const unsubscribe = ctx.slots.subscribe('conversation.chat.node', reconcile)
    reconcile()
    return () => { unsubscribe(); dispose?.() }
  })
}
