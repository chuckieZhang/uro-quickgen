export const quickCss = `
.us-quick-history{width:100%;height:100%;min-width:0;overflow:auto;padding:clamp(1rem,4%,3rem);background:var(--us-surface)}
.us-quick-history>:is(header,p,.us-history-row){max-width:48rem;margin-inline:auto}
.us-quick-history header{display:flex;gap:.5rem;align-items:center;margin-bottom:1rem}
.us-quick-history h2{margin:0 auto 0 0;font-size:1.125rem;font-weight:600}
.us-quick-history p{color:var(--us-muted)}
.us-quick-history p[role=alert]{color:var(--us-danger)}
.us-history-row{box-sizing:border-box;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:.25rem .8rem;width:100%;padding:1rem .625rem;text-align:start;border:0;border-bottom:1px solid var(--us-line);background:transparent;color:inherit;font:inherit;cursor:pointer}
.us-history-row:hover,.us-history-row:focus-visible{background:var(--us-hover)}
.us-history-row svg{grid-row:1/3;width:1.125rem;height:1.125rem;stroke-width:1.7;color:var(--us-muted)}
.us-history-row svg:last-child{grid-column:3}
.us-history-row strong{font-size:.9375rem;font-weight:500;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.us-history-row small{font-size:.8125rem;color:var(--us-muted);overflow-wrap:anywhere}
/* Extend only the open chat popup that owns the Studio tabs. */
[role=group][data-menu-material]:has(>.us-model-menu){width:min(290px,calc(100vw - 20px));max-height:min(380px,calc(100dvh - 90px))}
[role=group]:has(>.us-model-menu:not([data-tab=chat]))>:not(.us-model-menu,[aria-hidden=true]){display:none!important}
.us-model-popup{position:fixed;z-index:1000;display:flex;flex-direction:column;width:min(290px,calc(100vw - 20px));padding:4px;background:var(--us-surface);box-shadow:var(--us-floating-shadow);border:1px solid var(--us-soft-line);border-radius:16px;overflow:hidden}
.us-model-menu{order:-1;position:relative;min-height:0;display:flex;flex-direction:column;gap:5px;padding:3px}
.us-model-menu[data-tab=chat]{flex:none}
.us-model-menu *{box-sizing:border-box}
.us-model-menu :is(button,input){font:inherit;color:inherit;border:0;background:transparent}
.us-model-menu button{cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px;padding:5px;border-radius:8px}
.us-model-menu svg{width:15px;height:15px;flex:none;stroke-width:1.7}
.us-model-menu [data-model-tabs]{display:flex;gap:2px;flex:none}
.us-model-menu [data-model-tabs] button{flex:1;min-width:0;min-height:32px;white-space:nowrap;color:var(--us-muted)}
.us-model-menu button:hover,.us-model-menu button[aria-selected=true],.us-model-menu button[aria-pressed=true]{background:var(--us-tile);color:var(--us-text)}
.us-model-menu button[aria-pressed=true]{font-weight:600}
.us-model-filter{display:flex;align-items:center;gap:8px;flex:none;min-height:33px;padding:0 9px;color:var(--us-muted);border-radius:8px;border:1px solid var(--us-line)}
.us-model-filter:focus-within{border-color:var(--us-muted)}
html body .us-model-menu .us-model-filter input[type=search]{background:transparent!important;border-radius:0!important;padding-inline:0!important;box-shadow:none!important;flex:1;width:0;min-height:30px;padding:0;outline:0;color:var(--us-text)}
.us-model-filter input::-webkit-search-cancel-button{display:none}
.us-model-menu .us-model-list{flex:auto;overscroll-behavior:contain;margin:0;padding:0;max-height:288px}
.us-model-menu button.us-model-item{min-height:34px;padding:6px 10px;margin:1px 0;text-align:left;border:none}
.us-model-menu .us-model-name{font-weight:400}
.us-model-menu [aria-selected=true] .us-model-name{font-weight:600}
.us-model-menu [role=status],.us-menu-alert{display:flex;align-items:center;justify-content:center;gap:8px;padding:8px;margin:0;color:var(--us-muted)}
.us-model-menu .us-menu-alert{font-size:12px;color:var(--us-danger)}
.us-model-menu button:focus-visible{outline:2px solid var(--us-muted);outline-offset:-2px}
.us-composer[data-quick=true]{width:calc(100% - 32px);margin-inline:auto;padding:8px 8px 6px;background:var(--ds-surface-sunken,var(--us-tile));border-radius:var(--us-radius);border:1px solid transparent;box-shadow:none;animation:none}
.us-composer[data-quick=true]:focus-within{border-color:var(--us-text);box-shadow:0 0 0 3px color-mix(in srgb,var(--us-text) 22%,transparent)}
.us-composer[data-quick=true] .us-head{margin:2px 5px 10px}
.us-composer[data-quick=true] .us-head:has(.us-rail:empty){display:none}
.us-composer[data-quick=true] .us-rail{gap:6px}
.us-composer[data-quick=true] .us-slot{width:62px;height:64px;gap:6px;border:1px solid transparent;border-radius:8px;background:color-mix(in srgb,var(--us-surface) 65%,transparent);color:var(--us-text)!important}
.us-composer[data-quick=true] .us-slot:hover{border-color:var(--us-line);background:var(--us-surface)}
.us-composer[data-quick=true] .us-rail[data-populated=true] .us-slot{width:auto;height:32px;white-space:nowrap;gap:7px;padding:5px 9px}
.us-composer[data-quick=true][data-density] textarea.us-prompt[rows]{min-height:52px;max-height:min(168px,24dvh);padding:4px 6px 0;margin:0 0 12px;line-height:24px;font-size:14px;background:transparent!important;border-radius:0;outline:none!important;box-shadow:none!important}
.us-composer[data-quick=true] .us-prompt::placeholder{color:var(--us-muted);opacity:1}
.us-composer[data-quick=true][data-density=compact] .us-prompt{min-height:34px;margin-bottom:4px}
.us-add-reference.us-command{min-height:32px;padding:4px 8px;gap:5px;white-space:nowrap;border-radius:8px;color:var(--us-text)}
.us-add-reference.us-command:not(:disabled):hover{background:var(--us-tile)}
.us-image-viewer-toolbar:has(.us-add-reference){flex-wrap:wrap;gap:4px}
.us-image-viewer-toolbar:has(.us-add-reference)>span{min-width:8em}
@media(max-width:540px){.us-image-viewer-toolbar:has(.us-add-reference)>span{flex-basis:100%}}
.us-inline-row{display:flex;align-items:center;gap:10px;min-width:0;min-height:34px}
.us-inline-row .us-parameters,.us-inline-row .us-picker{padding:3px 9px;gap:5px;min-height:30px;max-width:42%;background:transparent;border:0;border-radius:100px;box-shadow:none;white-space:nowrap;font-size:13px!important;font-weight:400!important;color:var(--us-text)!important}
.us-inline-row .us-parameters span{overflow:hidden;text-overflow:ellipsis}
.us-inline-row .us-picker{margin-right:10px}
.us-inline-row :is(.us-picker,.us-parameters):not(:disabled):hover,.us-inline-row .us-picker[aria-expanded=true]{background:var(--us-hover);box-shadow:none}
.us-inline-row .us-icon{border-radius:50%;color:var(--us-text)!important}
.us-inline-row .us-icon[aria-pressed=true]{background:var(--us-pressed)}
.us-inline-row .us-submit{width:34px;height:34px;min-height:34px;min-width:34px;border:0;border-radius:50%;padding:0;box-shadow:none;background:var(--us-text)!important;color:var(--us-surface)!important}
.us-inline-row .us-submit>span{display:inline-flex;align-items:center}
.us-inline-row button.us-submit:disabled{opacity:.56!important;color:var(--us-surface)!important}
.us-inline-row .us-submit:not(:disabled):hover{opacity:.8}
.us-inline-row .us-submit svg{width:17px;height:17px}
.us-direct-footer .us-composer[data-quick=true]{width:100%;padding:8px 8px 6px;border-radius:var(--us-radius)}
@container(max-width:570px){
  .us-inline-row{gap:4px}
  .us-inline-row .us-picker{margin-right:0;max-width:50%;padding-inline:6px;flex:0 1 auto}
  .us-inline-row .us-parameters{padding:6px;flex:none}
  .us-inline-row .us-parameters span,.us-inline-row .us-parameters svg:last-child{display:none}
  .us-composer[data-quick=true] .us-rail{gap:4px}
  .us-composer[data-quick=true] .us-slot{width:52px;height:56px;gap:4px}
}
@container(max-width:350px){
  .us-inline-row{gap:2px}
  .us-inline-row .us-icon{width:28px;padding:5px}
  .us-inline-row .us-picker>svg:first-child{display:none}
  .us-inline-row .us-picker{max-width:calc(100% - 164px);flex:0 1 auto}
  .us-composer[data-quick=true] .us-slot{width:46px}
}
@media(max-width:540px){.us-model-menu .us-model-filter input{font-size:16px}.us-composer[data-quick=true]{width:calc(100% - 16px)}}
`
