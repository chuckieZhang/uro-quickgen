import { EXIT_DURATION } from './motion.js'

export const css = `
.us-quick-history,.us-model-popup,.us-model-menu,.us-composer,.us-dialog,.us-launch,.us-workbench,.us-direct-surface,.us-creation,.us-creation-settings,.us-creation-defaults,.us-model-retry,.us-model-failure{
  --us-bg:var(--dsw-alias-bg-module-platform,#f7f8f9);
  --us-surface:var(--dsw-alias-bg-base,#fff);
  --us-tile:color-mix(in srgb,var(--us-text) 4%,var(--us-bg));
  --us-text:var(--dsw-alias-label-primary,#25272b);
  --us-muted:var(--dsw-alias-label-secondary,#71757d);
  --us-line:color-mix(in srgb,var(--us-text) 10%,var(--us-bg));
  --us-soft-line:color-mix(in srgb,var(--us-text) 6%,var(--us-bg));
  --us-accent:var(--dsw-alias-brand-primary,#3469d6);
  --us-selected:color-mix(in srgb,var(--us-accent) 8%,var(--us-surface));
  --us-hover:color-mix(in srgb,var(--us-text) 5%,var(--us-surface));
  --us-pressed:color-mix(in srgb,var(--us-text) 9%,var(--us-surface));
  --us-danger:#b34148;
  --us-control-shadow:0 1px 2px #1418200a,inset 0 1px 0 #ffffff70;
  --us-raised-shadow:0 2px 4px -2px #14182020,0 8px 20px -10px #14182030;
  --us-floating-shadow:0 3px 8px -3px #14182026,0 18px 44px -12px #14182038;
  --us-dialog-shadow:0 8px 24px -8px #14182026,0 32px 80px -20px #14182040;
  --us-ease:cubic-bezier(.22,1,.36,1);
  --us-exit-duration:${EXIT_DURATION}ms;
  box-sizing:border-box;color:var(--us-text);font-family:inherit;letter-spacing:0;font-size:13px;line-height:1.5;
  -webkit-font-smoothing:antialiased;
}
.us-composer *,.us-dialog *{box-sizing:border-box;letter-spacing:0}
.us-composer[data-theme=dark],.us-dialog[data-theme=dark],.us-direct-surface[data-theme=dark]{--us-bg:#191a1d;--us-surface:#202125;--us-text:#f0f1f3;--us-muted:#a5a8b0;--us-accent:#8babef;--us-danger:#f0939a;color-scheme:dark}
.us-composer[data-theme=light],.us-dialog[data-theme=light],.us-direct-surface[data-theme=light]{--us-bg:#f8f9fa;--us-surface:#fff;--us-text:#25272b;--us-muted:#71757d;--us-accent:#3469d6;color-scheme:light}
body[data-ds-dark-theme] .us-composer[data-theme=auto],body[data-ds-dark-theme] .us-dialog[data-theme=auto],body[data-ds-dark-theme] .us-workbench,body[data-ds-dark-theme] .us-direct-surface[data-theme=auto]{--us-accent:#8babef;--us-danger:#f0939a;--us-surface:color-mix(in srgb,var(--us-bg) 95%,#fff);color-scheme:dark}
.us-composer[data-theme=dark],.us-dialog[data-theme=dark],body[data-ds-dark-theme] .us-composer[data-theme=auto],body[data-ds-dark-theme] .us-dialog[data-theme=auto],body[data-ds-dark-theme] .us-workbench{--us-control-shadow:0 1px 2px #0002,inset 0 1px 0 #ffffff09;--us-raised-shadow:0 2px 5px #0002,0 8px 20px -8px #0005;--us-floating-shadow:0 4px 12px #0003,0 20px 48px -12px #0009;--us-dialog-shadow:0 8px 24px #0003,0 32px 80px -16px #0008}
.us-composer{position:relative;container-type:inline-size;width:100%;min-width:0;background:var(--us-bg);border:1px solid var(--us-line);border-radius:var(--us-radius,22px);padding:var(--us-padding,18px);box-shadow:var(--us-control-shadow),0 12px 36px -22px #14182038;transition:border-color .18s,box-shadow .22s,background-color .18s;animation:us-reveal .24s var(--us-ease)}
.us-composer:focus-within{border-color:color-mix(in srgb,var(--us-accent) 32%,var(--us-line));box-shadow:var(--us-control-shadow),0 12px 40px -20px #14182030,0 0 0 3px color-mix(in srgb,var(--us-accent) 4%,transparent)}
.us-composer button,.us-composer select,.us-dialog button,.us-dialog input,.us-dialog select,.us-dialog textarea{font:inherit;color:inherit}
.us-composer button,.us-dialog button,.us-launch{cursor:pointer;touch-action:manipulation;transition:background-color .16s,border-color .16s,color .16s,box-shadow .18s,transform .16s var(--us-ease)}
.us-composer button:disabled,.us-dialog button:disabled{cursor:default;opacity:.42}
.us-composer :is(button,a,input,select):focus-visible,.us-dialog :is(button,a,input,select):focus-visible,.us-launch:focus-visible{outline:2px solid var(--us-accent,#277c68);outline-offset:2px}
.us-dialog h2:focus{outline:none}
.us-icon,.us-launch{display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;padding:7px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--us-muted)!important}
.us-icon:not(:disabled):hover,.us-launch:hover{background:var(--us-surface);border-color:var(--us-soft-line);color:var(--us-text)!important;box-shadow:var(--us-control-shadow)}
.us-icon:not(:disabled):active,.us-command:not(:disabled):active,.us-picker:not(:disabled):active{background:var(--us-pressed);box-shadow:inset 0 1px 2px #00000008;transform:translateY(1px)}
.us-quick-generate[aria-pressed=true]{color:var(--us-accent)!important;background:var(--us-selected);border-color:color-mix(in srgb,var(--us-accent) 25%,transparent)}
.us-tooltip{position:fixed;inset:auto;margin:0;padding:6px 9px;max-width:min(240px,calc(100vw - 16px));width:max-content;border:1px solid #ffffff1a;border-radius:6px;background:#27292e;color:#f9fafb;font-family:inherit;font-size:11px;line-height:1.5;font-weight:400;white-space:normal;text-align:left;overflow-wrap:anywhere;box-shadow:0 4px 12px #0002;pointer-events:none;animation:us-hint .12s ease-out}
.us-tooltip::backdrop{background:transparent}
.us-composer svg,.us-dialog svg{stroke-width:1.7}
.us-icon svg,.us-command svg,.us-picker svg,.us-launch svg,.us-submit svg,.us-done svg{width:16px;height:16px;flex:none}
@media(max-width:640px){.us-header-launch{display:none}}
.us-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;min-width:0}
.us-rail{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}
.us-rail[data-populated=true]{gap:6px}
.us-reference-heading{display:flex;align-items:center;gap:7px;min-height:32px;font-size:12px;font-weight:500;margin-right:6px}
.us-reference-heading>svg{width:16px;height:16px;color:var(--us-muted)}
.us-reference-heading output{font-size:11px;font-weight:400;color:var(--us-muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.us-slot{width:62px;height:64px;flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border:1px dashed color-mix(in srgb,var(--us-text) 17%,var(--us-bg));border-radius:8px;background:color-mix(in srgb,var(--us-surface) 55%,transparent);color:var(--us-muted)!important;font-size:11px!important;padding:8px 4px;overflow:hidden}
.us-slot:not(:disabled):hover{border-color:color-mix(in srgb,var(--us-accent) 55%,var(--us-line));background:var(--us-selected);color:var(--us-accent)!important}
.us-slot-symbol{position:relative;display:flex;width:22px;height:21px;align-items:center;justify-content:center}
.us-slot-symbol>svg{width:21px;height:21px}
.us-slot-symbol>.us-slot-plus{position:absolute;right:-5px;bottom:-3px;width:11px;height:11px;background:var(--us-bg);stroke-width:2;border-radius:2px}
.us-slot:not(:disabled):active{background:var(--us-selected);transform:translateY(1px)}
.us-rail[data-populated=true] .us-slot{flex-direction:row;gap:7px;width:auto;height:32px;padding:5px 9px;font-size:11px!important;border-style:solid;border-color:var(--us-soft-line);border-radius:6px}
.us-rail[data-populated=true] .us-slot-symbol{width:16px;height:16px}
.us-rail[data-populated=true] .us-slot-symbol>svg{width:15px;height:15px}
.us-rail[data-populated=true] .us-slot-symbol>.us-slot-plus{width:8px;height:8px;right:-3px;bottom:-2px}
.us-reference-stack{display:flex;align-items:center;gap:4px;min-width:0;margin:6px -4px -8px}
.us-reference-track{display:flex;align-items:center;flex:1;min-width:0;height:116px;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:thin;scrollbar-color:var(--us-line) transparent;padding:16px 12px 14px;scroll-padding-inline:12px}
.us-asset{position:relative;flex:none;width:68px;height:80px;margin-right:-20px;z-index:var(--us-stack-order)}
.us-asset:last-child{margin-right:0}
.us-asset[data-active=true],.us-asset:focus-within{z-index:60}
.us-composer .us-asset-trigger{display:block;width:68px;height:80px;padding:0;border:0;border-radius:7px;background:transparent;text-align:left;outline-offset:5px}
.us-asset-paper{display:block;width:100%;height:100%;padding:3px;border:1px solid var(--us-line);border-radius:7px;background:var(--us-surface);box-shadow:0 2px 4px #00000010,0 4px 9px #00000007;transform:translateY(var(--us-stack-y)) rotate(var(--us-tilt));transform-origin:50% 80%;transition:transform .26s cubic-bezier(.2,.8,.2,1),box-shadow .26s,border-color .16s;pointer-events:none}
.us-asset[data-active=true] .us-asset-paper{transform:translateY(-7px) rotate(0) scale(1.08);border-color:color-mix(in srgb,var(--us-accent) 50%,var(--us-line));box-shadow:0 6px 12px #00000018,0 12px 20px #00000009}
.us-asset-thumb{position:relative;display:grid;place-items:center;width:60px;height:57px;overflow:hidden;border-radius:4px;background:var(--us-tile)}
.us-asset img,.us-asset video{width:100%;height:100%;object-fit:cover;display:block}
.us-asset-caption{display:flex;align-items:center;justify-content:space-between;height:16px;padding:2px 3px 0;font-size:9px;color:var(--us-muted);font-variant-numeric:tabular-nums}
.us-asset-caption>svg{width:10px;height:10px}
.us-asset:has(.us-asset-preview):not(:last-child){margin-right:6px}
.us-composer .us-asset-preview{position:absolute;right:0;bottom:0;width:24px;height:24px;padding:0;border:0;border-radius:4px;background:transparent}
.us-composer .us-asset-preview:is(:hover,:focus-visible){background:color-mix(in srgb,var(--us-accent) 12%,transparent)}
.us-composer button.us-preview-media{padding:0;border:0;cursor:pointer}
@media(pointer:coarse){.us-composer .us-asset-preview{width:100%}}
.us-asset-media{width:100%;height:100%;display:grid;place-items:center;color:var(--us-muted)}
.us-asset-media>svg{width:20px;height:20px;stroke-width:1.5}
.us-stack-nav{display:none;flex:none;flex-direction:column;gap:4px;padding-left:4px;border-left:1px solid var(--us-soft-line)}
.us-reference-stack[data-overflow=true] .us-stack-nav{display:flex}
.us-stack-nav .us-icon{width:28px;height:30px;padding:6px}
.us-reference-preview{position:fixed;inset:auto;margin:0;width:264px;max-width:calc(100vw - 16px);max-height:calc(100dvh - 16px);padding:8px;border:1px solid var(--us-line);border-radius:8px;background:var(--us-surface);color:var(--us-text);box-shadow:0 16px 40px #0000001f,0 4px 12px #00000010;overflow:auto;opacity:0;transform:translateY(6px) scale(.96);transition:opacity .16s ease,transform .22s cubic-bezier(.2,.8,.2,1),display .22s allow-discrete,overlay .22s allow-discrete}
.us-reference-preview:popover-open{opacity:1;transform:none}
@starting-style{.us-reference-preview:popover-open{opacity:0;transform:translateY(6px) scale(.96)}}
.us-reference-preview::backdrop{background:transparent;pointer-events:none}
.us-preview-heading{display:flex;align-items:center;gap:8px;min-height:28px;margin:-3px -2px 5px 2px;font-size:11px;font-weight:500}
.us-preview-count{margin-left:auto;font-size:10px;color:var(--us-muted);font-weight:400;font-variant-numeric:tabular-nums}
.us-preview-heading .us-icon{width:26px;height:26px;padding:5px}
.us-preview-media{display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;width:100%;height:clamp(76px,25dvh,184px);overflow:hidden;border-radius:5px;background:var(--us-tile);animation:us-reference-image .2s ease-out}
.us-preview-media img,.us-preview-media video{display:block;width:100%;height:100%;min-width:0;min-height:0;object-fit:contain}
.us-preview-media audio{width:100%;max-width:100%}
.us-preview-media .us-asset-media>svg{width:36px;height:36px;stroke-width:1.2}
.us-asset-meta{min-width:0;display:flex;flex-direction:column;gap:2px;padding:9px 3px 7px}
.us-asset-meta strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:500;line-height:1.5}
.us-asset-meta>span{display:block;font-size:10px;line-height:1.5;color:var(--us-muted);font-variant-numeric:tabular-nums}
.us-preview-actions{display:flex;align-items:center;gap:4px;border-top:1px solid var(--us-soft-line);padding-top:6px}
.us-preview-error{margin:0 3px 9px;font-size:11px;line-height:1.6;color:var(--us-danger);overflow-wrap:anywhere;white-space:pre-wrap}
.us-upload-state{position:absolute;inset:0;display:grid;place-items:center;background:#16181d66;color:#fff}
.us-upload-state>svg{width:18px;height:18px}
.us-asset[data-status=queued] .us-upload-state{background:#16181d33}
.us-asset[data-status=failed] .us-asset-paper{border-color:var(--us-danger)}
.us-asset[data-status=failed] .us-upload-state{background:color-mix(in srgb,var(--us-danger) 85%,transparent)}
@keyframes us-reference-image{from{opacity:.4;transform:scale(.98)}to{opacity:1;transform:none}}
.us-top-actions{display:flex;align-items:center;flex:none;gap:12px;margin:0 -4px 0 0}
.us-dot{width:5px;height:5px;border-radius:50%;background:var(--us-muted);flex:none}
.us-dot[data-online=true]{background:var(--us-accent)}
.us-prompt{display:block;field-sizing:content;width:100%;min-height:84px;max-height:240px;resize:none;margin:22px 0 16px;padding:0 2px;border:0;outline:none;background:transparent;color:var(--us-text);font:inherit;font-size:15px;line-height:1.75;box-shadow:none;overflow:auto}
.us-prompt::placeholder{color:var(--us-muted);opacity:.85}
.us-composer[data-density=compact] .us-prompt{min-height:66px;margin:16px 0 12px}
.us-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:36px;min-width:0}
.us-selection{display:flex;align-items:center;gap:7px;min-width:0;max-width:100%}
.us-toolbar-tail{display:flex;align-items:center;gap:6px;flex:1;min-width:0}
.us-tools{display:flex;align-items:center;gap:2px;flex:none}
.us-command,.us-picker{display:inline-flex;align-items:center;gap:7px;min-height:34px;max-width:100%;padding:6px 9px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--us-text);font-weight:500!important;text-align:left;min-width:0;font-size:12px!important;line-height:1.5}
.us-command:not(:disabled):hover{background:var(--us-hover)}
.us-picker{max-width:196px;gap:7px;border-color:var(--us-line);background:var(--us-surface);box-shadow:var(--us-control-shadow)}
.us-picker:not(:disabled):hover{background:var(--us-surface);border-color:color-mix(in srgb,var(--us-text) 22%,var(--us-bg));box-shadow:var(--us-raised-shadow)}
.us-picker>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.us-picker>.us-picker-chevron{width:11px;height:11px;color:var(--us-muted)}
.us-mode{position:relative;display:flex;align-items:center;min-height:34px;flex:none;font-size:12px;font-weight:500;border:1px solid var(--us-soft-line);border-radius:7px;background:color-mix(in srgb,var(--us-surface) 50%,transparent);transition:background-color .16s,border-color .16s}
.us-mode:hover{background:var(--us-surface);border-color:var(--us-line)}
.us-mode>svg{position:absolute;left:9px;width:15px;height:15px;pointer-events:none}
.us-mode>svg:last-of-type{left:auto;right:8px;width:11px;height:11px;color:var(--us-muted);transition:transform .16s}
.us-mode select{appearance:none;align-items:center;min-height:32px;min-width:0;width:100%;padding-block:5px;padding-inline:30px 25px!important;border:0;border-radius:7px;background:transparent;cursor:pointer;font-size:12px}
.us-mode:has(select:disabled){opacity:.42}
.us-mode select:focus-visible{outline:none}
.us-mode:has(select:focus-visible){outline:2px solid var(--us-accent);outline-offset:2px}
.us-mode:has(select:open)>svg:last-of-type{transform:rotate(180deg)}
.us-spacer{flex:1;min-width:0}
.us-parameters{color:var(--us-muted)!important;white-space:nowrap;font-variant-numeric:tabular-nums;flex-shrink:1}
.us-parameters>span{overflow:hidden;text-overflow:ellipsis;min-width:0}
@container(max-width:360px){.us-toolbar-tail .us-parameters>span{display:none}.us-toolbar-tail .us-parameters{min-width:32px;justify-content:center}}
.us-estimate{display:inline-flex;align-items:center;justify-content:flex-end;gap:3px;font-size:11px;color:var(--us-muted);font-variant-numeric:tabular-nums;min-width:30px;flex:none;padding:0 3px;white-space:nowrap}
.us-estimate>svg{width:12px;height:12px;stroke-width:1.6}
.us-quote-loading{width:18px;height:5px;border-radius:2px;background:var(--us-line)}
.us-submit,.us-done{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:36px;min-width:80px;padding:7px 13px;border:1px solid color-mix(in srgb,var(--us-text) 92%,var(--us-surface));border-radius:8px;background:var(--us-text);color:var(--us-surface)!important;font-size:12px!important;font-weight:550!important;white-space:nowrap;flex:none;box-shadow:0 1px 2px #00000014,inset 0 1px 0 #ffffff1a}
.us-submit:not(:disabled):hover,.us-done:hover{background:color-mix(in srgb,var(--us-text) 82%,var(--us-bg));box-shadow:0 2px 5px #00000012}
.us-submit:not(:disabled):active,.us-done:not(:disabled):active{transform:translateY(1px);box-shadow:inset 0 1px 2px #0002}
.us-submit:disabled{background:var(--us-tile);border-color:var(--us-soft-line);color:var(--us-muted)!important;opacity:.65!important}
.us-error{display:flex;align-items:flex-start;gap:8px;color:var(--us-danger);font-size:12px;margin:12px 0 0;padding:7px 9px;border:1px solid color-mix(in srgb,var(--us-danger) 17%,var(--us-surface));border-radius:7px;background:color-mix(in srgb,var(--us-danger) 4%,var(--us-surface))}
.us-error p{margin:5px 0;flex:1;min-width:0;overflow-wrap:anywhere;white-space:pre-wrap}
.us-error>svg{width:16px;height:16px;flex:none;margin-top:6px}
.us-inert{display:flex;justify-content:center;padding:8px}

.us-dialog{position:fixed;inset:0;margin:auto;width:min(480px,calc(100vw - 32px));max-width:none;max-height:min(740px,calc(100dvh - 48px));padding:0;border:1px solid var(--us-line);border-radius:14px;background:var(--us-surface);box-shadow:var(--us-dialog-shadow);overflow:hidden}
.us-dialog[open]{display:flex;flex-direction:column;animation:us-reveal .24s var(--us-ease)}
.us-dialog[data-panel=models]{width:min(520px,calc(100vw - 32px))}
.us-dialog[data-panel=history]{width:min(580px,calc(100vw - 32px))}
.us-dialog::backdrop{background:#15181d38;backdrop-filter:blur(3px);animation:us-backdrop .2s ease-out}
.us-dialog[data-closing=true]{animation:us-dismiss var(--us-exit-duration) ease-in forwards;pointer-events:none}
.us-dialog[data-closing=true] *{pointer-events:none!important}
.us-dialog[data-closing=true]::backdrop{animation:us-backdrop-out var(--us-exit-duration) ease-in forwards}
.us-dialog-header{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:68px;padding:17px 24px;border-bottom:1px solid var(--us-soft-line);flex:none}
.us-dialog-header h2{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600;line-height:1.5;margin:0}
.us-heading-icon{display:grid;place-items:center;width:30px;height:30px;border:1px solid var(--us-soft-line);border-radius:8px;background:var(--us-tile);flex:none}
.us-heading-icon>svg{width:15px;height:15px;color:var(--us-muted);stroke-width:1.7}
.us-dialog-header>.us-icon{width:30px;height:30px;padding:7px;margin-right:-5px}
.us-dialog-body{padding:24px;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--us-line) transparent}
.us-dialog[data-panel=models]>.us-dialog-body{display:flex;flex-direction:column;overflow:hidden;height:506px}
.us-model-context{display:flex;align-items:center;gap:10px;margin:0 0 24px;min-width:0}
.us-model-context>div{min-width:0;flex:1}
.us-model-context strong{display:block;font-weight:550;font-size:13px;overflow-wrap:anywhere}
.us-model-context>div>span{display:flex;align-items:center;gap:7px;font-size:11px;color:var(--us-muted);margin-top:3px}
.us-model-symbol{width:32px;height:32px;flex:none;display:grid;place-items:center;border:1px solid var(--us-soft-line);border-radius:8px;background:var(--us-tile);color:var(--us-muted)}
.us-model-symbol svg{width:16px;height:16px}
.us-meta-dot{display:inline-block;width:2px;height:2px;background:currentColor;opacity:.5;border-radius:50%;flex:none}
.us-field{display:flex;flex-direction:column;gap:9px;margin:0 0 22px;min-width:0}
.us-settings-content>.us-field:last-child,.us-dialog-body>form>.us-field:last-child{margin-bottom:0}
.us-field>span,.us-field>label{font-size:13px;color:var(--us-muted);font-weight:500}
.us-field-title{display:flex;justify-content:space-between;gap:12px;align-items:center}
.us-field-title output{display:inline-flex;align-items:baseline;justify-content:center;min-width:48px;padding:3px 7px;border:1px solid var(--us-soft-line);border-radius:5px;background:var(--us-tile);font-size:12px;font-weight:550;color:var(--us-text);font-variant-numeric:tabular-nums}
.us-field-title output small{font-size:11px;color:var(--us-muted);font-weight:400;margin-left:4px}
.us-field input:not([type=range]):not([type=checkbox]),.us-select select,.us-search{min-height:36px;width:100%;padding:8px 11px;border:1px solid var(--us-line);border-radius:7px;background:var(--us-surface);outline-offset:2px;min-width:0;box-shadow:var(--us-control-shadow);transition:border-color .16s,box-shadow .16s}
.us-field input:not([type=range]):not([type=checkbox]):hover{border-color:color-mix(in srgb,var(--us-text) 24%,var(--us-bg))}
.us-select{position:relative;min-width:0}
.us-select select{appearance:none;padding-right:32px;cursor:pointer;font-variant-numeric:tabular-nums}
.us-select select:hover{border-color:color-mix(in srgb,var(--us-text) 26%,var(--us-bg))}
.us-select select:disabled{cursor:default;color:var(--us-muted)}
.us-select>svg{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:13px;height:13px;pointer-events:none;color:var(--us-muted)}
.us-field input[type=range]{appearance:none;width:100%;height:24px;background:transparent;cursor:pointer;accent-color:var(--us-accent);margin:0}
.us-field input[type=range]:focus-visible{outline:none}
.us-field input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:3px;background:linear-gradient(to right,var(--us-accent) 0 var(--us-range,0%),var(--us-line) var(--us-range,0%) 100%)}
.us-field input[type=range]::-webkit-slider-thumb{appearance:none;width:15px;height:15px;margin-top:-5.5px;border-radius:50%;border:2px solid var(--us-accent);background:var(--us-surface);box-shadow:0 1px 3px #0002;transition:box-shadow .16s}
.us-field input[type=range]:hover::-webkit-slider-thumb,.us-field input[type=range]:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 4px var(--us-selected),0 1px 3px #0002}
.us-field input[type=range]::-moz-range-track{height:4px;border-radius:3px;background:var(--us-line)}
.us-field input[type=range]::-moz-range-progress{height:4px;border-radius:3px;background:var(--us-accent)}
.us-field input[type=range]::-moz-range-thumb{width:11px;height:11px;border-radius:50%;border:2px solid var(--us-accent);background:var(--us-surface);box-shadow:0 1px 3px #0002}
.us-field input[type=range]:hover::-moz-range-thumb,.us-field input[type=range]:focus-visible::-moz-range-thumb{box-shadow:0 0 0 4px var(--us-selected),0 1px 3px #0002}
.us-range-limits{display:flex;align-items:center;justify-content:space-between;font-size:11px!important;margin-top:-9px;font-variant-numeric:tabular-nums}
.us-parameter-fields{display:flex;flex-direction:column}
.us-ratios{display:grid;grid-template-columns:repeat(auto-fit,minmax(42px,1fr));gap:5px}
.us-ratios>button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-width:0;height:64px;padding:7px 2px;border:1px solid var(--us-line);border-radius:7px;background:var(--us-surface);color:var(--us-muted);font-size:11px;font-variant-numeric:tabular-nums;box-shadow:var(--us-control-shadow)}
.us-ratios>button:not(:disabled):hover{background:var(--us-hover);border-color:color-mix(in srgb,var(--us-text) 28%,var(--us-bg));color:var(--us-text)}
.us-ratios>button[aria-pressed=true]{border-color:var(--us-accent);background:var(--us-selected);color:var(--us-accent);box-shadow:0 0 0 1px color-mix(in srgb,var(--us-accent) 12%,transparent)}
.us-ratios>button:not(:disabled):active{transform:translateY(1px)}
.us-ratio-symbol{height:22px;display:grid;place-items:center}
.us-ratio-symbol>span{border:1.25px solid currentColor;border-radius:2px;display:block}
.us-ratio-symbol>svg{width:21px;height:21px;stroke-width:1.4}
.us-segment{display:flex;gap:3px;padding:3px;border:1px solid var(--us-soft-line);border-radius:8px;background:color-mix(in srgb,var(--us-text) 3%,var(--us-surface))}
.us-segment button{min-height:30px;flex:1;min-width:0;padding:6px 8px;border:1px solid transparent;border-radius:5px;background:transparent;display:flex;justify-content:center;align-items:center;gap:6px;font-size:12px;color:var(--us-muted)}
.us-segment button[aria-pressed=true]{border-color:var(--us-line);background:var(--us-surface);color:var(--us-text);box-shadow:0 1px 3px #00000009;font-weight:550}
.us-segment button:not([aria-pressed=true]):not(:disabled):hover{color:var(--us-text);background:color-mix(in srgb,var(--us-surface) 70%,transparent)}
.us-segment button:not(:disabled):active{background:var(--us-pressed)}
.us-segment svg{width:15px;height:15px}
.us-themes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.us-themes button{position:relative;display:flex;flex-direction:column;align-items:stretch;gap:10px;min-width:0;padding:9px 9px 10px;border:1px solid var(--us-line);border-radius:8px;background:var(--us-surface);box-shadow:var(--us-control-shadow);color:var(--us-muted);font-size:11px}
.us-themes button:hover{border-color:color-mix(in srgb,var(--us-text) 24%,var(--us-bg));background:var(--us-hover)}
.us-themes button[aria-pressed=true]{border-color:var(--us-accent);background:var(--us-selected);color:var(--us-accent)}
.us-theme-preview{display:flex;align-items:center;justify-content:center;height:58px;border:1px solid #e1e3e6;border-radius:4px;background:#f2f3f5;padding:10px}
.us-theme-window{position:relative;display:flex;gap:3px;width:100%;max-width:82px;height:36px;padding:6px;border:1px solid #d6d9de;border-radius:5px;background:#fff;box-shadow:0 2px 3px #00000006}
.us-theme-window>i{display:block;width:8px;height:8px;border:1px solid #d4d8dd;border-radius:2px;background:#f4f5f7}
.us-theme-window>span{position:absolute;left:6px;bottom:7px;width:40%;height:2px;border-radius:2px;background:#cbd0d6}
.us-theme-window>b{position:absolute;right:5px;bottom:5px;width:10px;height:8px;border-radius:2px;background:#44484f}
.us-theme-preview[data-preview=dark]{background:#23252a;border-color:#30333a}
.us-theme-preview[data-preview=dark] .us-theme-window{background:#303339;border-color:#51555e}
.us-theme-preview[data-preview=dark] i{background:#41454d;border-color:#606773}
.us-theme-preview[data-preview=dark] b{background:#e2e6eb}
.us-theme-preview[data-preview=auto]{background:linear-gradient(120deg,#f2f3f5 49%,#292c32 50%);border-color:#b8bdc5}
.us-theme-label{display:flex;align-items:center;justify-content:center;gap:5px;line-height:1.5;flex-wrap:wrap}
.us-theme-label>svg{width:13px;height:13px;flex:none}
.us-theme-check{position:absolute;right:4px;top:4px;display:grid;place-items:center;width:15px;height:15px;border-radius:50%;color:var(--us-surface)}
.us-themes button[aria-pressed=true] .us-theme-check{background:var(--us-accent);box-shadow:0 0 0 2px var(--us-surface)}
.us-theme-check>svg{width:10px;height:10px;stroke-width:2.5}
.us-switch-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 0 0;border-top:1px solid var(--us-soft-line);cursor:pointer;font-size:12px}
.us-switch-row>span{display:flex;align-items:center;gap:8px}
.us-switch-row svg{width:15px;height:15px;color:var(--us-muted)}
.us-switch{appearance:none;position:relative;width:34px;height:20px;border-radius:12px;background:color-mix(in srgb,var(--us-muted) 35%,var(--us-surface));border:1px solid transparent;margin:0;flex:none;cursor:pointer;box-shadow:inset 0 1px 2px #0000000a;transition:background-color .18s,border-color .18s,box-shadow .18s}
.us-switch::before{content:'';position:absolute;width:14px;height:14px;left:2px;top:2px;border-radius:50%;background:var(--us-surface);box-shadow:0 1px 3px #0003;transition:transform .18s}
.us-switch:checked{background:var(--us-accent);border-color:var(--us-accent)}
.us-switch:checked::before{transform:translateX(14px);background:#fff}
.us-switch:not(:disabled):hover{box-shadow:0 0 0 3px var(--us-selected)}
.us-switch:disabled{opacity:.4;cursor:default}
.us-dialog-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;min-height:68px;padding:16px 24px;border-top:1px solid var(--us-soft-line);background:color-mix(in srgb,var(--us-bg) 55%,var(--us-surface))}
.us-dialog-actions>.us-command{color:var(--us-muted);font-size:11px!important;padding-left:7px;margin-left:-7px}
.us-dialog-actions>.us-command svg{width:13px;height:13px}
.us-done{min-height:34px;min-width:80px;gap:12px;font-size:12px!important;border-radius:7px}
.us-tabs{display:flex;gap:20px;margin:-4px 0 22px;border-bottom:1px solid var(--us-soft-line)}
.us-tabs button{position:relative;min-height:36px;padding:0 0 12px;background:transparent;border:0;color:var(--us-muted);font-size:12px}
.us-tabs button[aria-selected=true]{color:var(--us-text);font-weight:550}
.us-tabs button[aria-selected=true]::after{content:'';position:absolute;bottom:-1px;left:0;right:0;height:2px;border-radius:2px;background:var(--us-text)}
.us-settings-content{animation:us-content-in .2s var(--us-ease)}
.us-connection{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:11px 12px;padding:14px 0;border-bottom:1px solid var(--us-soft-line)}
.us-connection:first-of-type{padding-top:0}
.us-connection:last-child{border:0;padding-bottom:0}
.us-connection-name{display:flex;align-items:center;gap:8px;font-weight:550;font-size:13px}
.us-connection-status{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:11px;color:var(--us-muted);margin:4px 0 0 13px}
.us-connection-status>span:not(.us-meta-dot){white-space:nowrap}
.us-connection>.us-icon{border-color:var(--us-soft-line);background:var(--us-surface);box-shadow:var(--us-control-shadow)}
.us-connection>.us-icon[aria-expanded=true]{color:var(--us-accent)!important;border-color:color-mix(in srgb,var(--us-accent) 40%,var(--us-line));background:var(--us-selected)}
.us-connection form{grid-column:1/-1;display:flex;gap:8px;align-items:center}
.us-key-field{display:flex;align-items:center;gap:4px;min-width:0;width:100%;padding:3px;border:1px solid var(--us-line);border-radius:7px;background:var(--us-surface);transition:border-color .16s,box-shadow .16s}
.us-key-field:focus-within{border-color:var(--us-accent);box-shadow:0 0 0 2px var(--us-selected)}
.us-key-field input{width:100%;min-width:0;background:transparent;border:0;padding:6px 7px;font-size:12px;outline:none!important}
.us-key-field>.us-save-key{width:28px;height:28px;padding:6px;border-radius:5px}
.us-key-field>.us-save-key:not(:disabled){color:var(--us-accent)!important;background:var(--us-selected)}
.us-search-wrap{position:relative;flex:none}
.us-search-wrap>svg{position:absolute;width:16px;height:16px;left:11px;top:11px;color:var(--us-muted);pointer-events:none}
.us-search{padding:9px 38px 9px 35px;min-height:40px;font-size:13px!important}
.us-search::-webkit-search-cancel-button{appearance:none}
.us-search-wrap>.us-icon{position:absolute;right:5px;top:5px;width:30px;height:30px;padding:7px}
.us-search::placeholder{color:var(--us-muted)}
.us-search:focus{border-color:color-mix(in srgb,var(--us-text) 30%,var(--us-surface));outline:none!important;box-shadow:0 0 0 3px color-mix(in srgb,var(--us-text) 4%,transparent)}
.us-model-count{display:flex;align-items:center;justify-content:flex-end;min-height:32px;margin:5px 0 4px;font-size:11px;color:var(--us-muted);flex:none}
.us-model-list{min-height:0;flex:1;overflow:auto;margin:0 -7px;padding:3px;scroll-padding:3px;scrollbar-width:thin;scrollbar-color:var(--us-line) transparent;animation:us-content-in .18s var(--us-ease)}
.us-model-item{display:flex;width:100%;align-items:center;text-align:left;gap:12px;padding:10px 12px;min-height:56px;border:1px solid transparent;border-radius:8px;background:transparent;margin:2px 0;transition:background-color .16s,border-color .16s}
.us-model-item:hover{background:var(--us-hover)}
.us-model-item[aria-selected=true]{background:var(--us-selected);border-color:color-mix(in srgb,var(--us-accent) 18%,var(--us-surface))}
.us-model-item[aria-selected=true] .us-model-symbol{color:var(--us-accent);background:var(--us-surface);border-color:color-mix(in srgb,var(--us-accent) 15%,var(--us-surface))}
.us-model-name{flex:1;min-width:0;font-size:13px;font-weight:500;overflow-wrap:anywhere}
.us-model-check{width:16px;flex:none;color:var(--us-accent)}
.us-model-check>svg{width:16px;height:16px;stroke-width:2}
.us-job{padding:16px 0;border-bottom:1px solid var(--us-soft-line)}
.us-job:first-child{padding-top:0}
.us-job:last-child{border-bottom:0;padding-bottom:0}
.us-job-header{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;font-size:12px}
.us-job-header>div{min-width:0}
.us-job-header strong{font-weight:550;overflow-wrap:anywhere;font-size:13px}
.us-job-header time{display:block;font-size:10px;color:var(--us-muted);margin-top:3px;font-variant-numeric:tabular-nums}
.us-job-status{display:flex;align-items:center;gap:5px;color:var(--us-muted);white-space:nowrap;font-size:11px;flex:none;margin-top:2px}
.us-job-status>svg{width:13px;height:13px}
.us-job-status:is([data-status=completed],[data-status=succeeded]){color:var(--us-accent)}
.us-job-status:is([data-status=failed],[data-status=unknown]){color:var(--us-danger)}
.us-job p{font-size:12px;overflow-wrap:anywhere;margin:9px 0;line-height:1.7}
.us-result{position:relative;margin:12px 0}
.us-job video,.us-job img{display:block;max-height:300px;width:100%;object-fit:contain;border:1px solid var(--us-soft-line);border-radius:8px;background:var(--us-tile)}
.us-job audio{width:100%;margin:10px 0}
.us-result:has(audio){padding-right:42px}
.us-download{position:absolute;right:8px;top:8px;border-color:var(--us-line);background:var(--us-surface);box-shadow:0 2px 6px #0000000a;text-decoration:none;transition:background-color .16s,box-shadow .16s}
.us-download:hover{background:var(--us-hover)}
.us-result:has(audio) .us-download{right:0;top:20px}
.us-job-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.us-job-actions>.us-command{border-color:var(--us-soft-line);font-size:11px!important;min-height:32px}
.us-job-actions>.us-command svg{width:14px;height:14px}
.us-job-actions a{color:var(--us-text);text-decoration:none;font-size:12px}
.us-job-actions>.us-danger{margin-left:auto;color:var(--us-danger)}
.us-job progress{width:100%;height:3px;accent-color:var(--us-accent)}
.us-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:160px;color:var(--us-muted);font-size:12px;text-align:center;padding:32px 12px}
.us-empty>svg{width:28px;height:28px;stroke-width:1.25;opacity:.65}
.us-empty p{margin:0}
.us-footnote{font-size:12px;color:var(--us-muted);margin:8px 0}
.us-status-label{font-size:11px;color:var(--us-muted);display:flex;gap:6px;align-items:center}
.us-spin{animation:us-spin 1s linear infinite}
@keyframes us-spin{to{transform:rotate(360deg)}}
@keyframes us-upload{from{transform:translateX(0)}to{transform:translateX(150%)}}
@keyframes us-hint{from{opacity:0;translate:0 2px}to{opacity:1;translate:0 0}}
@keyframes us-reveal{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
@keyframes us-dismiss{from{opacity:1;transform:none}to{opacity:0;transform:translateY(5px) scale(.99)}}
@keyframes us-content-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes us-backdrop{from{opacity:0}to{opacity:1}}
@keyframes us-backdrop-out{from{opacity:1}to{opacity:0}}
@supports(appearance:base-select){
  .us-select select,.us-mode select,.us-select select::picker(select),.us-mode select::picker(select){appearance:base-select}
  .us-select select::picker-icon,.us-mode select::picker-icon{display:none}
  .us-select select::picker(select),.us-mode select::picker(select){min-width:anchor-size(width);max-width:calc(100vw - 24px);max-height:min(320px,60dvh);padding:5px;margin-block:6px;border:1px solid var(--us-line);border-radius:8px;background:var(--us-surface);color:var(--us-text);box-shadow:var(--us-floating-shadow);font-family:inherit;font-size:12px;scrollbar-width:thin;scrollbar-color:var(--us-line) transparent;opacity:0;translate:0 -4px;transition:opacity .16s,translate .22s var(--us-ease),display .16s allow-discrete,overlay .16s allow-discrete}
  .us-select select:open::picker(select),.us-mode select:open::picker(select){opacity:1;translate:0 0}
  @starting-style{.us-select select:open::picker(select),.us-mode select:open::picker(select){opacity:0;translate:0 -4px}}
  .us-select option,.us-mode option{display:flex;align-items:center;gap:10px;min-height:34px;padding:7px 9px;border-radius:5px;cursor:pointer;font-size:12px}
  .us-select option:hover,.us-mode option:hover{background:var(--us-hover)}
  .us-select option:checked,.us-mode option:checked{background:var(--us-selected);color:var(--us-accent);font-weight:500}
  .us-select option::checkmark,.us-mode option::checkmark{order:1;margin-left:auto;font-size:12px}
}
@container(max-width:650px){.us-toolbar{gap:8px}.us-selection{width:100%}.us-toolbar-tail{flex-basis:100%}.us-picker{max-width:260px;flex:1}.us-picker>.us-picker-chevron{margin-left:auto}.us-toolbar-tail .us-parameters{margin-left:-4px}.us-estimate{margin-left:3px}.us-tools{gap:2px}}
@media(max-width:640px){
  .us-composer{padding:14px;border-radius:min(var(--us-radius,22px),22px)}
  .us-slot{width:48px;height:58px;font-size:10px!important;gap:7px;padding:6px 3px}.us-slot-symbol{transform:scale(.85)}
  .us-reference-heading{flex-basis:100%;min-height:28px}.us-rail[data-populated=true] .us-slot-symbol{transform:none}
  .us-reference-stack{margin-top:4px}.us-stack-nav .us-icon{width:32px;height:36px}
  .us-rail{gap:6px}.us-head{gap:4px}.us-top-actions{margin:0 -4px 0 0}
  .us-prompt{font-size:16px;min-height:80px;margin:20px 0 14px}.us-composer[data-density=compact] .us-prompt{min-height:64px}
  .us-toolbar{gap:7px}.us-toolbar-tail{gap:3px}.us-picker{max-width:none}.us-selection{gap:8px}
  .us-mode,.us-command,.us-picker{min-height:36px}.us-mode select{min-height:34px}.us-tools>.us-icon{width:30px;height:36px;padding:7px}.us-parameters{gap:5px;font-size:11px!important;padding:4px 3px}
  .us-submit{min-height:36px;min-width:36px;padding:8px}.us-submit>span{display:none}.us-estimate{font-size:10px;min-width:25px;padding:0 2px}
  .us-dialog{width:calc(100vw - 24px);max-height:calc(100dvh - 32px);border-radius:12px}.us-dialog[data-panel=models],.us-dialog[data-panel=history]{width:calc(100vw - 24px)}
  .us-dialog-body{padding:18px}.us-dialog-header{padding:13px 18px;min-height:60px}.us-dialog-header>.us-icon{width:32px;height:32px}
  .us-dialog-actions{padding:12px 18px;min-height:62px}.us-dialog-actions>.us-done{min-height:36px}
  .us-ratios{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.us-ratios>button{height:54px;gap:6px;font-size:11px}
  .us-segment button{min-height:36px}.us-themes{gap:6px}.us-themes button{padding:7px 7px 9px}.us-theme-preview{height:54px;padding:7px}.us-theme-label{font-size:10px;gap:4px}.us-field{margin-bottom:20px}.us-model-context{margin-bottom:22px}
  .us-model-item{min-height:54px}.us-search{font-size:16px!important}.us-field input:not([type=range]),.us-connection input{font-size:16px}
}
@media(pointer:coarse){.us-stack-nav .us-icon,.us-preview-actions .us-icon,.us-preview-heading .us-icon{width:44px;height:44px;padding:12px}}
@media(max-width:360px){.us-tools>.us-icon{width:28px}.us-toolbar-tail{gap:2px}.us-estimate{gap:2px;min-width:20px}.us-mode select,.us-picker{font-size:11px!important}.us-theme-label>svg{display:none}.us-connection-status{gap:5px;font-size:10px}}
@media(prefers-reduced-motion:reduce){.us-composer,.us-composer *,.us-dialog,.us-dialog *,.us-dialog::backdrop{transition:none!important;animation:none!important}}
@media(prefers-reduced-motion:reduce){.us-mode-switch::before,.us-select select::picker(select),.us-mode select::picker(select){transition:none!important;animation:none!important}}
`
