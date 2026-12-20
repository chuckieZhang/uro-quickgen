export const creationCss = `
.us-creation{min-width:0;max-width:100%;padding:4px 0 12px;animation:us-turn-in .3s ease-out}
.us-creation *,.us-creation-settings *{box-sizing:border-box;letter-spacing:0}
.us-creation-heading{display:flex;align-items:center;gap:9px;flex-wrap:wrap;min-height:32px;margin-bottom:12px}
.us-creation-heading strong{font-size:13px;font-weight:550;overflow-wrap:anywhere}
.us-creation-heading svg{width:15px;height:15px}
.us-creation-price{margin-left:auto;font-size:11px;color:var(--us-muted)}
.us-creation-status-line{display:flex;align-items:center;gap:7px;margin:0 0 12px;font-size:12px;line-height:1.6;color:var(--us-muted);overflow-wrap:anywhere}
.us-creation-status-line svg{width:15px;height:15px;flex:none}
.us-creation-status-line[data-phase=completed]{color:var(--us-text)}
.us-creation-status-line[data-phase=completed] svg{color:var(--us-accent)}
.us-creation-status-line[data-phase=failed]{color:var(--us-danger)}
.us-creation .us-generation-caption{flex-wrap:wrap;gap:8px}
.us-creation .us-generation-label{min-width:0;white-space:normal;overflow-wrap:anywhere}
.us-creation-receipt{min-width:0;margin:4px 0 12px;color:var(--us-muted);font-size:12px;line-height:1.6}
.us-creation-receipt>summary{display:flex;align-items:center;gap:6px;min-height:30px;cursor:pointer;list-style:none}
.us-creation-receipt>summary::-webkit-details-marker{display:none}
.us-creation-receipt>summary svg{width:14px;height:14px;flex:none;transition:transform .18s ease}
.us-creation-receipt[open]>summary svg{transform:rotate(90deg)}
.us-creation-receipt>summary:focus-visible{outline:2px solid var(--us-accent);outline-offset:3px;border-radius:4px}
.us-creation-receipt>div{padding:8px 0 8px 20px;color:var(--us-text)}
.us-creation-pending,.us-creation-error{display:flex;align-items:center;gap:9px;font-size:12px;line-height:1.6;overflow-wrap:anywhere}
.us-creation-pending{color:var(--us-muted);min-height:64px}
.us-creation-error{color:var(--us-danger);align-items:flex-start}
.us-creation-error>span{min-width:0;flex:1;white-space:pre-wrap;overflow-wrap:anywhere}
.us-creation-pending>svg,.us-creation-error>svg{width:16px;height:16px;flex:none}
.us-creation-error>svg{margin-top:2px}
.us-creation .us-turn-media{width:min(480px,100%)}
.us-creation a,.us-creation button,.us-creation-settings button{font:inherit;color:inherit;text-decoration:none;cursor:pointer}
.us-creation button:disabled,.us-creation-settings button:disabled{opacity:.5;cursor:default}
.us-creation :is(button,a,input):focus-visible,.us-creation-settings :is(select,button):focus-visible{outline:2px solid var(--us-accent);outline-offset:3px}
.us-creation-settings{min-width:0;padding:2px 0 8px}
.us-creation-settings h2{font-size:15px;font-weight:550;margin:0 0 22px}
.us-dialog .us-creation-settings h2{display:none}
.us-default-row{display:grid;grid-template-columns:minmax(130px,1fr) minmax(0,1.5fr);align-items:center;gap:16px;padding:18px 0;border-bottom:1px solid var(--us-soft-line)}
.us-default-row>span:first-child{display:flex;align-items:center;gap:9px;font-size:12px}
.us-default-row svg{width:16px;height:16px;color:var(--us-muted);flex:none}
.us-default-select{position:relative;display:flex;align-items:center;min-width:0}
.us-default-select select{appearance:none;width:100%;min-width:0;border:1px solid var(--us-line);border-radius:6px;padding:9px 28px 9px 10px;background:var(--us-surface);color:var(--us-text);font:inherit;text-overflow:ellipsis;cursor:pointer;transition:background-color .18s,border-color .18s}
.us-default-select select:disabled{cursor:wait;opacity:.65}
.us-default-select select:not(:disabled):hover{background:var(--us-hover);border-color:color-mix(in srgb,var(--us-accent) 28%,var(--us-line))}
.us-default-select select:focus-visible{outline:2px solid var(--us-accent);outline-offset:2px}
.us-default-select>svg{position:absolute;right:8px;width:13px;height:13px;pointer-events:none;color:var(--us-muted)}
.us-default-select[data-unavailable=true] select{color:var(--us-danger)}
.us-default-value{font-size:12px;color:var(--us-muted);padding:9px 10px;overflow-wrap:anywhere}
.us-default-actions{display:flex;align-items:center;gap:12px;margin-top:16px;min-height:24px}
.us-default-feedback{display:flex;align-items:center;gap:5px;min-width:52px;min-height:24px;color:var(--us-muted);font-size:11px;white-space:nowrap}
.us-default-feedback>svg{width:13px;height:13px;flex:none}
.us-default-feedback>.lucide-check{color:var(--us-accent)}
.us-default-error{display:flex;align-items:center;gap:6px;flex-basis:100%;min-width:0;margin:5px 5px 0;color:var(--us-danger);font-size:12px}
.us-default-error>svg{width:14px;height:14px;flex:none}
.us-default-error>span{min-width:0;overflow-wrap:anywhere}
.us-default-error .us-icon{margin-left:auto}
@media(max-width:480px){.us-default-row{grid-template-columns:1fr;gap:10px;padding:14px 0}.us-creation-price{margin-left:0}.us-default-actions{flex-wrap:wrap}}
@media(prefers-reduced-motion:reduce){.us-creation{animation:none}.us-creation-receipt>summary svg,.us-default-select select{transition:none}}
`
