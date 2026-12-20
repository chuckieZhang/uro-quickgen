export const threadCss = `
.us-direct-surface{position:fixed;z-index:18;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;background:var(--us-surface)}
.us-direct-surface *{box-sizing:border-box;letter-spacing:0}
.us-direct-surface button,.us-direct-surface a{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;text-decoration:none}
.us-direct-surface button:disabled{cursor:default;opacity:.5}
.us-direct-surface :is(button,a,input,select):focus-visible{outline:2px solid var(--us-accent);outline-offset:3px}
.us-direct-surface svg{stroke-width:1.7}
.us-thread-region{position:relative;min-height:0;flex:1}
.us-thread-scroll{height:100%;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--us-line) transparent;outline:none}
.us-thread-content{width:min(800px,100%);margin:0 auto;padding:28px 24px 20px}
.us-turn{padding:0 0 34px;animation:us-turn-in .36s cubic-bezier(.16,1,.3,1)}
.us-turn:last-child{padding-bottom:8px}
.us-user-message{width:fit-content;max-width:85%;margin-left:auto;margin-bottom:26px;padding:12px 17px;border-radius:8px;background:var(--us-tile);font-size:14px;line-height:1.8;overflow-wrap:anywhere}
.us-user-message p{margin:0;white-space:pre-wrap}
.us-followup-label{display:flex;align-items:center;gap:5px;color:var(--us-muted);font-size:10px;margin-bottom:5px}
.us-followup-label svg{width:12px;height:12px}
.us-assistant-message{min-width:0}
.us-turn-heading{display:flex;align-items:center;gap:9px;margin:0 0 13px;font-size:12px;min-height:28px;flex-wrap:wrap}
.us-turn-heading strong{font-size:13px;font-weight:550;overflow-wrap:anywhere}
.us-turn-mark{display:grid;place-items:center;width:26px;height:26px;flex:none;border:1px solid var(--us-soft-line);border-radius:7px;color:var(--us-accent);background:var(--us-surface)}
.us-turn-mark svg{width:15px;height:15px}
.us-turn-provider{font-size:11px;color:var(--us-muted)}
.us-turn-heading time{font-size:10px;color:var(--us-muted);margin-left:auto;font-variant-numeric:tabular-nums}
.us-turn-media{width:min(480px,100%);min-width:0}
.us-generation-wait{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:flex-end;aspect-ratio:var(--us-image-ratio,1);width:100%;min-height:150px;border:1px solid var(--us-soft-line);border-radius:8px;background:color-mix(in srgb,var(--us-text) 5%,var(--us-surface));color:var(--us-muted)}
.us-generation-grain{position:absolute;inset:0;background:repeating-linear-gradient(0deg,transparent 0 3px,color-mix(in srgb,var(--us-text) 2%,transparent) 3px 4px),repeating-linear-gradient(90deg,transparent 0 3px,color-mix(in srgb,var(--us-text) 2%,transparent) 3px 4px);opacity:.7}
.us-generation-sweep{position:absolute;inset:-50% -80%;background:linear-gradient(110deg,transparent 35%,color-mix(in srgb,var(--us-surface) 75%,transparent) 49%,transparent 63%);animation:us-generation-sweep 3.2s ease-in-out infinite;will-change:transform}
.us-generation-frame{position:absolute;left:50%;top:46%;width:72px;height:64px;transform:translate(-50%,-50%);display:grid;place-items:center;color:var(--us-muted)}
.us-generation-frame>svg{width:27px;height:27px;opacity:.4;animation:us-generation-breathe 2.6s ease-in-out infinite}
.us-generation-frame>span{position:absolute;width:13px;height:13px;border-color:color-mix(in srgb,var(--us-text) 19%,transparent);border-style:solid;animation:us-generation-breathe 2.6s ease-in-out infinite}
.us-generation-frame>span:nth-of-type(1){left:0;top:0;border-width:1px 0 0 1px;border-radius:4px 0 0 0}
.us-generation-frame>span:nth-of-type(2){right:0;top:0;border-width:1px 1px 0 0;border-radius:0 4px 0 0;animation-delay:.2s}
.us-generation-frame>span:nth-of-type(3){right:0;bottom:0;border-width:0 1px 1px 0;border-radius:0 0 4px 0;animation-delay:.4s}
.us-generation-frame>span:nth-of-type(4){left:0;bottom:0;border-width:0 0 1px 1px;border-radius:0 0 0 4px;animation-delay:.6s}
.us-generation-caption{position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:20px;font-size:12px}
.us-generation-label{color:var(--us-text);font-weight:500}
.us-generation-clock{display:flex;align-items:center;gap:7px;font-size:11px;font-variant-numeric:tabular-nums}
.us-generation-clock svg{width:13px;height:13px;color:var(--us-accent)}
.us-generation-wait progress{position:absolute;bottom:0;left:0;width:100%;height:3px;border:0;accent-color:var(--us-accent)}
.us-thread-image{position:relative;isolation:isolate;aspect-ratio:var(--us-image-ratio,1);width:100%;border-radius:8px;background:var(--us-tile);overflow:hidden}
.us-thread-image-open{display:block;position:relative;width:100%;height:100%;padding:0;border:0;background:transparent;border-radius:8px}
.us-thread-image img{display:block;width:100%;height:100%;object-fit:contain;opacity:0}
.us-thread-image[data-loaded=true] img{opacity:1;animation:us-generated-image .65s cubic-bezier(.16,1,.3,1)}
.us-thread-image-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:9px;flex-direction:column;font-size:12px;color:var(--us-muted)}
.us-thread-image-loading>svg{width:22px;height:22px}
.us-thread-expand{position:absolute;right:12px;top:12px;display:grid;place-items:center;width:32px;height:32px;border-radius:7px;background:#fff;color:#25272b;box-shadow:0 2px 8px #0002;opacity:0;transform:translateY(-3px);transition:opacity .2s,transform .2s}
.us-thread-expand svg{width:15px;height:15px}
.us-thread-image-open:hover .us-thread-expand,.us-thread-image-open:focus-visible .us-thread-expand{opacity:1;transform:none}
.us-thread-result video{display:block;width:100%;max-height:440px;border-radius:8px;background:#111}
.us-thread-result audio{width:100%}
.us-failure-details{margin-top:8px;font-size:12px;color:var(--us-muted)}
.us-failure-details summary{cursor:pointer;width:fit-content}
.us-failure-details pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}
.us-result-actions{display:flex;align-items:center;gap:4px;flex-wrap:wrap;min-height:40px;margin:8px 0 0}
.us-result-actions>.us-icon{width:30px;height:30px;padding:7px}
.us-result-actions>.us-continue{margin-right:5px;border:1px solid var(--us-soft-line);min-height:30px;font-size:11px!important;padding:4px 9px}
.us-actual-cost{margin-left:auto;font-size:10px;color:var(--us-muted)}
.us-thread-error{display:flex;align-items:flex-start;gap:8px;max-width:480px;color:var(--us-danger);font-size:12px;line-height:1.7;margin-top:10px}
.us-thread-error>svg{width:16px;height:16px;flex:none;margin-top:2px}
.us-thread-error p{margin:0;overflow-wrap:anywhere;white-space:pre-wrap;min-width:0;flex:1}
.us-thread-bottom{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);width:34px;height:34px;border:1px solid var(--us-line);border-radius:50%;background:var(--us-surface);box-shadow:var(--us-raised-shadow)}
.us-direct-footer{flex:none;max-height:55%;overflow-y:auto;background:var(--us-surface);padding:10px 24px 20px;border-top:1px solid var(--us-soft-line);scrollbar-width:thin}
.us-direct-footer-inner{width:min(800px,100%);margin:0 auto}
.us-direct-footer .us-composer{padding:14px 16px;box-shadow:0 3px 18px -8px #1418201c;border-radius:16px;animation:none}
.us-direct-footer .us-studio-modes{padding-bottom:10px;margin-bottom:0}
.us-direct-footer .us-prompt{min-height:42px;max-height:120px;margin:15px 0 12px;font-size:14px;line-height:1.65}
.us-direct-footer .us-head:has(.us-rail:empty){display:none}
.us-continuation{display:flex;align-items:center;gap:10px;margin-top:12px;min-width:0;max-width:100%;font-size:11px}
.us-continuation>img{width:36px;height:36px;border-radius:5px;object-fit:cover;flex:none;background:var(--us-tile)}
.us-continuation>span{min-width:0;flex:1}
.us-continuation strong{display:block;font-size:11px;font-weight:500}
.us-continuation>span>span{display:block;color:var(--us-muted);font-size:10px;margin-top:1px}
.us-continuation .us-icon{width:28px;height:28px}
.us-estimate{min-width:108px;justify-content:center;font-size:10px;gap:5px;max-width:100%}
.us-estimate[data-source=recent]{color:var(--us-muted)}
.us-estimate[data-source=live]{color:var(--us-accent)}
.us-image-viewer{position:fixed;inset:0;width:min(1100px,calc(100vw - 32px));height:min(850px,calc(100dvh - 32px));padding:0;border:1px solid var(--us-line);border-radius:8px;background:var(--us-surface);color:var(--us-text);overflow:hidden;box-shadow:var(--us-dialog-shadow)}
.us-image-viewer[open]{display:flex;flex-direction:column}
.us-image-viewer::backdrop{background:#11182080;backdrop-filter:blur(5px)}
.us-image-viewer-toolbar{display:flex;align-items:center;gap:8px;padding:12px 16px;flex:none;border-bottom:1px solid var(--us-soft-line);font-size:12px}
.us-image-viewer-toolbar>span{flex:1;overflow-wrap:anywhere}
.us-image-viewer>img{width:100%;height:100%;min-height:0;object-fit:contain;padding:16px;background:var(--us-tile)}
@keyframes us-generation-sweep{0%,10%{transform:translateX(-28%)}90%,100%{transform:translateX(28%)}}
@keyframes us-generation-breathe{0%,100%{opacity:.35}50%{opacity:.7}}
@keyframes us-generated-image{from{opacity:.2;filter:blur(8px);transform:scale(1.015)}to{opacity:1;filter:blur(0);transform:none}}
@keyframes us-turn-in{from{opacity:0;translate:0 8px}to{opacity:1;translate:0 0}}
@media(max-width:640px){
  .us-thread-content{padding:20px 16px 12px}.us-turn{padding-bottom:26px}.us-user-message{max-width:92%;font-size:13px;padding:10px 13px;margin-bottom:20px}
  .us-turn-media{width:min(440px,100%)}.us-generation-caption{padding:15px;font-size:11px}.us-turn-heading{gap:7px}.us-turn-heading time{font-size:9px}
  .us-direct-footer{padding:8px 10px 12px;max-height:55%}.us-direct-footer .us-composer{padding:11px 12px;border-radius:14px}.us-direct-footer .us-prompt{font-size:16px;min-height:32px;max-height:85px;margin:12px 0 10px}
  .us-direct-footer .us-studio-modes{padding-bottom:8px}.us-direct-footer .us-head:has(.us-rail:empty){display:none}
  .us-estimate{min-width:101px;font-size:10px;gap:3px}.us-toolbar-tail .us-parameters{max-width:120px}.us-actual-cost{font-size:9px}
}
@media(pointer:coarse){.us-thread-expand{opacity:1;transform:none}.us-result-actions>.us-icon{width:38px;height:38px;padding:10px}}
@container(max-width:280px){
  .us-direct-footer .us-studio-modes{gap:6px}.us-direct-footer .us-mode-switch{flex:1;min-width:0}
  .us-direct-footer .us-mode-switch>button{height:32px;min-width:0;padding:3px 4px;gap:3px;white-space:normal;font-size:11px;line-height:1.2}
  .us-direct-footer .us-mode-switch>button>svg{display:none}.us-direct-footer .us-top-actions>.us-icon{width:28px;height:32px;padding:7px}
}
@media(prefers-reduced-motion:reduce){.us-direct-surface *,.us-direct-surface *::before,.us-direct-surface *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
`
