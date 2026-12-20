import { createElement as h } from 'react'
import type { Screenplay } from './screenplay.js'

const css = `
.uro-screenplay{box-sizing:border-box;width:100%;max-width:760px;min-width:0;margin:0 auto;padding:24px;color:inherit;font-family:inherit;font-size:14px;line-height:1.8;letter-spacing:0;overflow-wrap:anywhere;white-space:normal;text-align:left}
.uro-screenplay *{box-sizing:border-box;max-width:100%;letter-spacing:0}
.uro-screenplay h2{margin:0 0 8px;font-size:20px;line-height:1.4;font-weight:600}
.uro-screenplay h3{margin:24px 0 8px;font-size:14px;font-weight:600}
.uro-screenplay p{white-space:pre-wrap;margin:0 0 12px}
.uro-screenplay-meta{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--pf-muted,var(--us-muted,#656870))}
.uro-screenplay ol,.uro-screenplay ul{padding-left:22px;margin:0}
.uro-screenplay li{padding-left:4px;margin-bottom:16px;white-space:pre-wrap}
.uro-screenplay details{border-top:1px solid var(--pf-line,var(--us-line,#dfe1e5));padding-top:12px;margin-top:24px}
.uro-screenplay summary{cursor:pointer;font-size:13px;font-weight:600;min-height:32px}
@media(max-width:600px){.uro-screenplay{padding:16px;font-size:16px}.uro-screenplay h2{font-size:18px}}
`
export function ScreenplayView({ value }: { value: Screenplay }) {
  const { brief, story } = value.data
  const list = (items: string[] | undefined) => items?.length ? h('ul', null, items.map((text, index) => h('li', { key: index }, text))) : null
  return h('article', { className: 'uro-screenplay', 'aria-label': '剧本预览' },
    h('style', null, css), h('header', null, h('h2', null, brief.title),
      h('div', { className: 'uro-screenplay-meta' }, ...[`修订 ${value.revision}`, brief.durationMs ? `${brief.durationMs / 1000} 秒` : '', brief.aspectRatio, brief.genre].filter(Boolean).map((text, index) => h('span', { key: index }, text)))),
    h('section', null, h('h3', null, '故事梗概'), h('p', null, story.synopsis)),
    h('section', null, h('h3', null, '分段剧情'), h('ol', null, story.beats.map((beat, index) => h('li', { key: `${beat.id}:${index}` }, beat.description)))),
    brief.soundInstruction ? h('section', null, h('h3', null, '声音要求'), h('p', null, brief.soundInstruction)) : null,
    h('details', null, h('summary', null, '创作依据与设定'),
      brief.source ? h('p', null, brief.source) : null,
      brief.mustKeep?.length ? h('section', null, h('h3', null, '保留要求'), list(brief.mustKeep)) : null,
      story.facts?.length ? h('section', null, h('h3', null, '已确认内容'), list(story.facts)) : null,
      story.additions?.length ? h('section', null, h('h3', null, '补充设定'), list(story.additions)) : null))
}
