import { FRAME_DURATION, PREVIEW_EXIT_DURATION } from './motion.js'

export const workbenchCss = `
.us-script-list .us-story-node{margin-bottom:4px}.us-workbench .us-workbench-media:has(.uro-screenplay){display:block;overflow:auto;background:var(--us-surface);min-height:100px;margin:0;border:0;border-radius:0;box-shadow:none}
.us-studio-modes{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-2px 0 18px;padding-bottom:14px;border-bottom:1px solid var(--us-soft-line)}
.us-mode-switch{position:relative;isolation:isolate;display:inline-grid;grid-template-columns:repeat(2,minmax(0,1fr));flex:none;padding:3px;border:1px solid var(--us-soft-line);border-radius:8px;background:var(--us-tile)}
.us-mode-switch::before{content:'';position:absolute;z-index:-1;left:3px;top:3px;bottom:3px;width:calc((100% - 6px)/2);border:1px solid var(--us-line);border-radius:5px;background:var(--us-surface);box-shadow:var(--us-control-shadow);transition:transform .36s var(--us-ease)}
.us-mode-switch[data-mode=agent]::before{transform:translateX(100%)}
.us-mode-switch>button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:30px;padding:4px 10px;border:1px solid transparent;border-radius:5px;background:transparent;color:var(--us-muted);font:inherit;font-size:12px;white-space:nowrap;cursor:pointer}
.us-mode-switch>button>svg{width:14px;height:14px}
.us-mode-switch>button[aria-pressed=true]{color:var(--us-text);font-weight:600}
.us-mode-switch>button:not(:disabled):hover{color:var(--us-text)}
.us-mode-switch>button:disabled{opacity:.45;cursor:default}

.us-workbench,[data-us-agent-layout]{--us-agent-accent:var(--dsw-alias-brand-primary-new-colorprimary-new-color,#4176e6);--us-agent-canvas:var(--dsw-alias-bg-base,#fff);--us-agent-paper:var(--dsw-alias-bg-base,#fff);--us-agent-green:#397d72;--us-agent-blue:#4b6cac;--us-agent-amber:#956d29;--us-agent-rose:#a55f79;--us-ease:cubic-bezier(.16,1,.3,1)}
.us-workbench{--us-bg:#f7f8fa;--us-surface:var(--dsw-alias-bg-base,#fff);--us-tile:#f0f1f3;--us-text:var(--dsw-alias-label-primary,#25262a);--us-muted:var(--dsw-alias-label-secondary,#6c6e76);--us-line:#e0e2e6;--us-soft-line:#eceef0;--us-accent:color-mix(in srgb,var(--us-agent-accent) 88%,#000);--us-selected:color-mix(in srgb,var(--us-agent-accent) 7%,var(--us-surface));--us-hover:#eff0f3;--us-action-bg:color-mix(in srgb,var(--us-agent-accent) 94%,#000);--us-action-text:#fff;--us-control-shadow:0 1px 2px #18181b08,inset 0 1px 0 #ffffffb3;--us-raised-shadow:0 3px 6px -3px #18181b24,0 12px 26px -10px #18181b26;position:fixed;display:block;z-index:3;pointer-events:none;color:var(--us-text);font-size:13px;line-height:1.5;letter-spacing:0;box-sizing:border-box}
body[data-ds-dark-theme] :is(.us-workbench,[data-us-agent-layout]){--us-agent-canvas:#1b1b1d;--us-agent-paper:#1b1b1d;--us-agent-green:#91bfb1;--us-agent-blue:#a0b7e6;--us-agent-amber:#d4b57c;--us-agent-rose:#d9a2b7}
body[data-ds-dark-theme] .us-workbench{--us-bg:#202022;--us-surface:#262628;--us-tile:#1b1b1d;--us-text:#eeeef0;--us-muted:#a4a4ad;--us-line:#38383c;--us-soft-line:#303034;--us-accent:#a4beff;--us-selected:#2b303c;--us-hover:#303034;--us-action-bg:color-mix(in srgb,var(--us-agent-accent) 68%,#fff);--us-action-text:#121826;--us-control-shadow:0 1px 3px #0003,inset 0 1px 0 #ffffff08;--us-raised-shadow:0 3px 8px #0003,0 12px 24px -8px #0007}
.us-workbench *{box-sizing:border-box;letter-spacing:0;min-width:0}
.us-workbench{--us-spring:cubic-bezier(.2,1.45,.4,1);--us-frame-duration:${FRAME_DURATION}ms;--us-preview-exit:${PREVIEW_EXIT_DURATION}ms}
.us-workbench button,.us-workbench input,.us-workbench select,.us-workbench textarea{font:inherit;color:inherit}
.us-workbench button,.us-workbench a{touch-action:manipulation;cursor:pointer;transition:background-color .22s,border-color .22s,color .22s,box-shadow .3s,transform .32s var(--us-ease)}
.us-workbench button:disabled{opacity:.4;cursor:default}
.us-workbench :is(button,a,input,select,textarea):focus-visible{outline:2px solid var(--us-accent);outline-offset:3px}
.us-workbench svg{width:16px;height:16px;stroke-width:1.7;flex:none}
.us-workbench :is(.us-icon,.us-command):not(:disabled):active{transform:translateY(1px) scale(.97);transition-duration:.1s}
.us-workbench [data-node-type=character]{--us-node-tone:var(--us-agent-rose)}
.us-workbench [data-node-type=scene]{--us-node-tone:var(--us-agent-green)}
.us-workbench [data-node-type=prop]{--us-node-tone:var(--us-agent-amber)}
.us-workbench [data-node-type=shot]{--us-node-tone:var(--us-agent-blue)}

.us-workbench-header{position:absolute;inset:0 0 auto;z-index:2;height:56px;display:flex;align-items:center;gap:24px;padding:0 20px;border-bottom:1px solid var(--us-line);background:var(--us-bg);color:var(--us-text);pointer-events:auto;box-shadow:0 2px 8px #18181b04;animation:us-header-in .4s var(--us-ease)}
.us-workbench-header::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:2px;background:var(--us-agent-accent);transform:scaleX(0);transform-origin:left;pointer-events:none;opacity:0}
.us-workbench[data-running=true] .us-workbench-header::after{animation:us-run-scan 2.4s ease-in-out infinite}
.us-workbench-brand{display:flex;gap:10px;align-items:center;flex:none}.us-workbench-brand>strong{font-size:16px;font-weight:650}
.us-workbench-mark{display:grid;place-items:center;width:30px;height:30px;border:1px solid color-mix(in srgb,var(--us-agent-accent) 18%,var(--us-line));border-radius:7px;color:var(--us-accent);background:var(--us-selected);box-shadow:var(--us-control-shadow)}.us-workbench-mark svg{width:18px;height:18px}
.us-workbench-header .us-mode-switch::before{border-color:var(--us-line);background:var(--us-surface);box-shadow:var(--us-control-shadow),0 1px 4px #18181b0a}
.us-workbench-header .us-mode-switch>button[aria-pressed=true]{color:var(--us-text)}
.us-workbench-header .us-mode-switch>button[aria-pressed=true]>svg{color:var(--us-accent)}
.us-workbench-header .us-icon:not(:disabled):hover{background:var(--us-surface);color:var(--us-text)!important;border-color:var(--us-line)}
.us-workbench-context{display:flex;align-items:baseline;gap:8px;min-width:0;max-width:min(42%,420px);padding-left:18px;border-left:1px solid var(--us-line)}.us-workbench-context-label{font-size:10px;color:var(--us-muted)}.us-workbench-context strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:600}.us-workbench-context>span:last-child{flex:none;font-size:10px;color:var(--us-muted);font-variant-numeric:tabular-nums}
.us-agent-status{display:flex;align-items:center;gap:8px;flex:none;font-size:12px;color:var(--us-muted)}.us-agent-status .us-dot{position:relative;background:var(--us-agent-green)}.us-agent-status .us-dot::after{content:'';position:absolute;inset:-4px;border:1px solid var(--us-accent);border-radius:50%;opacity:0}.us-workbench[data-running=true] .us-agent-status .us-dot{background:var(--us-accent)}.us-workbench[data-running=true] .us-agent-status .us-dot::after{animation:us-status-pulse 1.8s ease-out infinite}

.us-workbench-panes{position:absolute;left:0;top:56px;bottom:0;width:var(--us-workbench-panes);display:grid;grid-template-columns:minmax(208px,.64fr) minmax(300px,1.36fr);pointer-events:none}
.us-asset-panel,.us-preview-panel{display:flex;flex-direction:column;min-height:0;background:var(--us-bg);border-right:1px solid var(--us-line);pointer-events:auto;overflow:hidden}
.us-asset-panel{animation:us-pane-in .52s 40ms var(--us-ease) backwards}
.us-preview-panel{overflow-y:auto;background:var(--us-tile);animation:us-pane-in .52s 100ms var(--us-ease) backwards}
.us-pane-header{display:flex;align-items:center;gap:8px;min-height:48px;height:48px;flex:none;padding:0 14px;border-bottom:1px solid var(--us-line);background:var(--us-bg)}
.us-pane-header>h2{overflow:hidden;text-overflow:ellipsis;font-size:13px;font-weight:600;margin:0;white-space:nowrap}.us-pane-header>svg{color:var(--us-muted);width:16px;height:16px}
.us-pane-count{flex:none;font-variant-numeric:tabular-nums;font-size:11px;color:var(--us-muted);white-space:nowrap;min-width:16px;text-align:center}
.us-asset-panel>.us-pane-header>.us-pane-count{padding:1px 6px;border-radius:4px;background:var(--us-tile);color:var(--us-muted)}
.us-pane-header .us-icon{width:30px;height:30px;padding:6px}
.us-workbench-search{display:flex;align-items:center;gap:8px;min-height:36px;margin:14px 14px 8px;padding:7px 10px;border:1px solid var(--us-line);border-radius:7px;background:var(--us-surface);box-shadow:var(--us-control-shadow);color:var(--us-muted);flex:none;transition:border-color .22s,box-shadow .3s}
.us-workbench-search>svg{width:15px;height:15px}.us-workbench-search>input{width:100%;min-width:0;padding:0;border:0;background:transparent;font-size:12px;outline:none}
.us-workbench-search:focus-within{border-color:var(--us-accent);box-shadow:0 0 0 3px var(--us-selected)}
.us-storyboard{flex:none;max-height:36%;padding:10px 14px 12px;border-bottom:1px solid var(--us-line);overflow:auto;scrollbar-width:thin;background:var(--us-surface)}
.us-storyboard-heading,.us-asset-section-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:28px;color:var(--us-muted);font-size:11px;font-weight:600}
.us-storyboard-actions{display:flex;gap:3px}.us-storyboard-actions .us-icon{width:25px;height:25px;padding:5px;color:var(--us-node-tone)!important;background:color-mix(in srgb,var(--us-node-tone) 7%,var(--us-surface))}.us-storyboard-actions .us-icon:not(:disabled):hover{background:color-mix(in srgb,var(--us-node-tone) 16%,var(--us-surface));border-color:color-mix(in srgb,var(--us-node-tone) 25%,transparent);transform:translateY(-2px)}
.us-storyboard-list{display:flex;flex-direction:column;gap:6px;padding-top:6px}
.us-story-node{position:relative;display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:8px;width:100%;padding:8px;border:1px solid transparent;border-radius:7px;background:transparent;text-align:left;animation:us-item-in .42s var(--us-item-delay,0ms) var(--us-ease) backwards}
.us-story-node::before{content:'';position:absolute;left:-1px;top:12px;bottom:12px;width:3px;border-radius:2px;background:var(--us-node-tone);opacity:0;transform:scaleY(.35);transition:opacity .2s,transform .36s var(--us-ease)}
.us-story-node:hover{background:var(--us-hover);transform:translateX(2px)}
.us-story-node[aria-pressed=true]{border-color:var(--us-line);background:var(--us-bg);box-shadow:0 2px 5px #18181b08}
.us-story-node[aria-pressed=true]::before{opacity:1;transform:scaleY(1)}
.us-story-node[aria-pressed=true] .us-story-node-icon{animation:us-node-select .44s var(--us-spring)}
.us-story-node-icon{transition:transform .44s var(--us-spring)}
.us-story-node:focus-visible .us-story-node-icon{transform:scale(1.08) rotate(-3deg)}
.us-story-node-icon{display:grid;place-items:center;width:36px;height:38px;overflow:hidden;border:1px solid color-mix(in srgb,var(--us-node-tone) 18%,var(--us-line));border-radius:6px;background:color-mix(in srgb,var(--us-node-tone) 9%,var(--us-surface));color:var(--us-node-tone)}.us-story-node-icon svg{width:17px;height:17px}.us-story-node-icon img{width:100%;height:100%;object-fit:cover}
.us-story-node-copy{display:flex;flex-direction:column;gap:4px;min-width:0}.us-story-node-copy strong{font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.us-story-node-copy small{display:flex;align-items:center;gap:4px;font-size:10px;color:var(--us-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.us-story-node-copy small svg{width:11px;height:11px;color:var(--us-node-tone)}
.us-story-node-count{font-size:10px;color:var(--us-muted);white-space:nowrap;font-variant-numeric:tabular-nums}.us-story-node[aria-pressed=true] .us-story-node-count{color:var(--us-node-tone)}
.us-storyboard-empty{display:flex;align-items:center;gap:7px;padding:12px 5px;color:var(--us-muted);font-size:11px}.us-storyboard-empty svg{width:15px;height:15px;color:var(--us-accent)}
.us-asset-groups{flex:1;overflow:auto;scrollbar-width:thin;padding-bottom:16px}.us-asset-section-heading{padding:9px 14px 3px}
.us-asset-group{--us-group-tone:var(--us-agent-amber);border-bottom:1px solid var(--us-soft-line);padding:2px 14px 14px}.us-asset-group[data-group=elements]{--us-group-tone:var(--us-agent-green)}.us-asset-group[data-group=shots]{--us-group-tone:var(--us-agent-blue)}.us-asset-group:last-of-type{border-bottom:0}
.us-asset-group>summary{display:flex;align-items:center;gap:7px;min-height:40px;font-size:12px;font-weight:500;cursor:pointer;list-style:none;border-radius:5px;color:var(--us-muted);transition:color .22s}.us-asset-group>summary::-webkit-details-marker{display:none}
.us-asset-group>summary:focus-visible{outline:2px solid var(--us-accent);outline-offset:2px}
.us-asset-group>summary>svg{width:12px;height:12px;color:var(--us-group-tone);transition:transform .32s var(--us-ease)}.us-asset-group[open]>summary>svg{transform:rotate(90deg)}
.us-asset-group>summary>span:last-child{margin-left:auto;padding:1px 6px;border-radius:4px;background:var(--us-tile);font-size:10px;font-weight:500;font-variant-numeric:tabular-nums}
.us-workbench-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:14px 10px;padding-top:4px}
.us-workbench-asset{display:flex;flex-direction:column;padding:0;background:transparent;border:0;border-radius:7px;text-align:left;width:100%;animation:us-item-in .44s var(--us-item-delay,0ms) var(--us-ease) backwards}
.us-workbench-thumb{position:relative;display:grid;place-items:center;width:100%;aspect-ratio:4/5;background:color-mix(in srgb,var(--us-group-tone) 7%,var(--us-surface));border:1px solid var(--us-line);border-radius:7px;overflow:hidden;box-shadow:var(--us-control-shadow);transition:border-color .22s,box-shadow .34s,transform .48s var(--us-spring)}
.us-workbench-thumb>img,.us-workbench-thumb>video{display:block;width:100%;height:100%;object-fit:cover;min-height:0;min-width:0;transition:transform .55s var(--us-ease)}
.us-workbench-thumb>svg{width:25px;height:25px;color:var(--us-group-tone);stroke-width:1.3}
.us-workbench-asset[aria-pressed=true] .us-workbench-thumb{border-color:var(--us-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--us-accent) 25%,transparent),var(--us-raised-shadow)}
.us-workbench-asset:focus-visible .us-workbench-thumb{transform:translateY(-5px) scale(1.02);box-shadow:var(--us-raised-shadow)}
.us-workbench-asset[aria-pressed=true]:hover .us-workbench-thumb{box-shadow:0 0 0 2px color-mix(in srgb,var(--us-accent) 25%,transparent),var(--us-raised-shadow)}
.us-workbench-asset:active .us-workbench-thumb{transform:translateY(-1px) scale(.98);transition-duration:.1s}
.us-workbench-kind{position:absolute;left:6px;bottom:6px;display:grid;place-items:center;width:20px;height:20px;border:1px solid #ffffff38;border-radius:5px;background:#242427cf;color:#f5f5f7;backdrop-filter:blur(4px)}.us-workbench-kind>svg{width:12px;height:12px}
.us-workbench-asset[data-media-type=video] .us-workbench-kind{background:#244575d9}.us-workbench-asset[data-media-type=audio] .us-workbench-kind{background:#72415bd9}
.us-workbench-check{position:absolute;right:6px;top:6px;width:18px;height:18px;display:grid;place-items:center;border-radius:50%;background:var(--us-action-bg);color:var(--us-action-text);box-shadow:0 2px 5px #0002;opacity:0;transform:scale(.65);transition:opacity .2s,transform .38s var(--us-ease)}
.us-workbench-check>svg{width:12px;height:12px;stroke-width:2.5}.us-workbench-asset[aria-pressed=true] .us-workbench-check{opacity:1;transform:scale(1)}
.us-workbench-check{transition:opacity .2s,transform .42s var(--us-spring)}
.us-workbench-check svg path{stroke-dasharray:24;stroke-dashoffset:24;transition:stroke-dashoffset .34s .08s ease-out}.us-workbench-asset[aria-pressed=true] .us-workbench-check svg path{stroke-dashoffset:0}
.us-workbench-thumb::after,.us-attach-asset::after{content:'';position:absolute;inset:-30% -20%;background:linear-gradient(105deg,transparent 30%,#ffffff35 48%,#ffffff0a 57%,transparent 70%);transform:translateX(-160%) skewX(-12deg);pointer-events:none}
.us-workbench-asset:focus-visible .us-workbench-thumb::after,.us-attach-asset:focus-visible::after{animation:us-sheen .72s var(--us-ease)}
.us-workbench-asset-name{display:block;width:100%;font-size:12px;line-height:18px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:7px 1px 1px;color:var(--us-muted);transition:color .22s}.us-workbench-asset[aria-pressed=true] .us-workbench-asset-name{color:var(--us-text);font-weight:500}
.us-asset-panel-footer{flex:none;padding:12px 14px;border-top:1px solid var(--us-line);background:var(--us-surface)}.us-asset-panel-footer .us-command{width:100%;font-size:12px!important;gap:9px;color:var(--us-text);border:1px solid var(--us-line);background:var(--us-bg);box-shadow:var(--us-control-shadow)}

.us-preview-toolbar{display:flex;align-items:center;gap:8px;min-height:54px;padding:10px 16px;flex:none}.us-preview-source{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--us-muted)}.us-preview-source>svg{width:13px;height:13px;color:var(--us-agent-blue)}
.us-node-kind{flex:none;padding:2px 6px;border:1px solid color-mix(in srgb,var(--us-node-tone) 18%,transparent);border-radius:4px;background:color-mix(in srgb,var(--us-node-tone) 8%,var(--us-bg));font-size:10px;color:var(--us-node-tone)}
.us-version-strip{display:flex;align-items:center;gap:10px;min-height:74px;flex:none;padding:0 16px 8px;overflow:hidden}.us-version-strip>span{flex:none;font-size:10px;color:var(--us-muted)}
.us-version-strip>div{display:flex;align-items:center;gap:6px;min-width:0;overflow:auto;padding:7px 5px 5px;scrollbar-width:thin}
.us-version-strip button{position:relative;display:flex;align-items:center;gap:5px;flex:none;min-width:62px;height:48px;padding:2px 5px 2px 2px;border:1px solid var(--us-line);border-radius:6px;background:var(--us-surface);color:var(--us-muted);margin-right:-2px;transform-origin:50% 80%;transition:transform .42s var(--us-spring),opacity .25s,box-shadow .3s,border-color .22s}
.us-version-strip button:focus-visible{transform:translateY(-3px) scale(1.09);z-index:3;box-shadow:var(--us-raised-shadow)}.us-version-strip button:active{transform:translateY(-1px) scale(.98)}
.us-version-strip button::after{content:'';position:absolute;inset:-2px;border:1px solid var(--us-accent);border-radius:7px;opacity:0;pointer-events:none}.us-version-strip button[aria-pressed=true]::after{animation:us-selection-ring .48s ease-out}
.us-version-strip button[aria-pressed=true]{border-color:var(--us-accent);color:var(--us-accent);background:var(--us-selected);box-shadow:0 0 0 1px var(--us-accent),0 5px 14px color-mix(in srgb,var(--us-accent) 12%,transparent)}
.us-version-strip button>span{display:grid;place-items:center;width:38px;height:40px;overflow:hidden;border-radius:4px;background:var(--us-tile)}.us-version-strip img{display:block;width:100%;height:100%;object-fit:cover}.us-version-strip button>small{font-size:10px;font-weight:600;font-variant-numeric:tabular-nums}
.us-preview-tools{display:flex;align-items:center;gap:1px;padding:2px;border:1px solid var(--us-line);border-radius:7px;background:var(--us-surface);box-shadow:var(--us-control-shadow)}
.us-preview-tools .us-icon{width:28px;height:28px;padding:6px}.us-preview-tools [data-fullscreen]{margin-left:3px}
.us-zoom{min-width:42px;height:28px;border:0;border-radius:5px;background:transparent;font-size:11px!important;font-variant-numeric:tabular-nums}.us-zoom:hover{background:var(--us-hover)}
.us-workbench-media{--us-stage-bg:#252527;--us-stage-text:#ededf0;--us-stage-muted:#b0b0b8;--us-stage-line:#ffffff24;--us-stage-control:#ffffff0a;position:relative;isolation:isolate;display:flex;align-items:center;justify-content:center;flex:1;min-height:100px;margin:0 16px 16px;overflow:auto;background:var(--us-stage-bg);color:var(--us-stage-text);border:1px solid #ffffff10;border-radius:8px;box-shadow:inset 0 1px 0 #ffffff0a,0 2px 4px #18181b0f,0 14px 32px -15px #18181b36;scrollbar-width:thin;scrollbar-color:#76767f transparent;transition:box-shadow .32s,border-color .24s}
body[data-ds-dark-theme] .us-workbench-media{--us-stage-bg:#141416;box-shadow:inset 0 1px 0 #ffffff05,0 12px 28px -12px #0008}
.us-workbench-media:focus-within,.us-workbench-media:hover{border-color:#92929b38;box-shadow:inset 0 1px 0 #ffffff0a,0 2px 4px #18181b12,0 18px 36px -15px #18181b40}
.us-workbench-media[data-kind=empty]{--us-stage-bg:var(--us-bg);--us-stage-text:var(--us-text);--us-stage-muted:var(--us-muted);--us-stage-line:var(--us-line);--us-stage-control:var(--us-surface);border-color:var(--us-line);box-shadow:inset 0 1px 0 #ffffff05}
.us-workbench-media[data-kind=image]{display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center}
.us-workbench-media>img,.us-workbench-media>video{display:block;object-fit:contain;width:100%;height:100%;min-width:0;min-height:0;flex:none}
.us-workbench-media>img{grid-area:1/1;transition:width .28s var(--us-ease),height .28s var(--us-ease)}
.us-workbench-media>img[data-current]{z-index:1;animation:us-frame-in var(--us-frame-duration) var(--us-ease) backwards}.us-workbench-media>img.us-preview-previous{z-index:0;pointer-events:none;animation:us-frame-out var(--us-frame-duration) var(--us-ease) both}
.us-workbench-media[data-kind=image][data-zoomed=false]{overflow:hidden}
.us-workbench-media[data-zoomed=true]{align-items:flex-start;justify-content:flex-start}.us-workbench-media[data-zoomed=true]>img{align-self:start;justify-self:start}
.us-workbench-media[data-kind=text]{background:var(--us-surface);color:var(--us-text);border-color:var(--us-line)}
.us-workbench-media>pre{align-self:stretch;width:100%;margin:0;padding:18px;font:12px/1.8 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.us-workbench-media>:is(video,pre,.us-audio-preview,.us-workbench-empty){animation:us-item-in .4s var(--us-ease)}
.us-preview-loading{position:absolute;z-index:2;right:12px;bottom:12px;display:grid;place-items:center;width:32px;height:32px;border:1px solid #ffffff20;border-radius:7px;background:#252528de;color:#d3defa;box-shadow:0 2px 8px #0003}
.us-audio-preview{display:flex;align-items:center;justify-content:center;gap:26px;flex-direction:column;width:100%;padding:20px}.us-audio-preview>svg{width:64px;height:64px;stroke-width:1;color:#d7a6bc}.us-audio-preview>audio{width:100%;max-width:320px}
.us-preview-info{display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--us-line);padding:14px 16px 16px;flex:none;background:var(--us-bg)}
.us-preview-details{display:flex;flex-direction:column;gap:10px;min-height:0}
.us-node-info-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:16px;color:var(--us-muted);font-size:11px}.us-node-info-heading>span:first-child{font-weight:600;color:var(--us-text)}
.us-node-prompt{display:flex;flex-direction:column;gap:5px}.us-node-prompt textarea{width:100%;resize:vertical;min-height:52px;padding:9px 10px;border:1px solid var(--us-line);border-radius:7px;background:var(--us-surface);box-shadow:var(--us-control-shadow);font-size:12px;line-height:1.6;outline-offset:2px;transition:border-color .22s,box-shadow .3s}.us-node-prompt textarea:focus{border-color:var(--us-accent);outline:0;box-shadow:0 0 0 3px var(--us-selected)}
.us-node-actions{display:flex;align-items:center;gap:8px;min-height:30px}.us-node-actions .us-command{min-height:30px;padding:5px 8px;font-size:11px!important;color:var(--us-accent)}.us-node-task-state,.us-node-save-state{font-size:10px;color:var(--us-muted)}.us-node-save-state{color:var(--us-accent);min-width:28px}
.us-asset-name-input{width:100%;min-height:30px;border:1px solid transparent;border-radius:5px;padding:3px 5px;background:transparent;font-size:13px!important;font-weight:500!important;transition:border-color .22s,background-color .22s}.us-asset-name-input:hover,.us-asset-name-input:focus{border-color:var(--us-line);background:var(--us-surface)}
.us-asset-info-line{display:flex;align-items:center;gap:10px}.us-asset-group-picker{max-width:140px}.us-asset-group-picker select{min-height:32px;padding:5px 30px 5px 10px;font-size:12px}.us-asset-info-line>span:not(.us-spacer){font-size:11px;color:var(--us-muted);white-space:nowrap}
.us-attach-asset{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:38px;padding:8px 12px;border:1px solid color-mix(in srgb,var(--us-action-bg) 85%,#000);border-radius:7px;background:var(--us-action-bg);color:var(--us-action-text)!important;box-shadow:inset 0 1px 0 #ffffff24,0 2px 4px #18181b14,0 6px 14px -8px #18181b3d;font-size:13px!important;font-weight:500!important}
.us-attach-asset{position:relative;overflow:hidden}.us-attach-asset>svg{transition:transform .42s var(--us-spring)}.us-attach-asset:focus-visible>svg:not(.us-spin){transform:translateY(-1px) rotate(-12deg) scale(1.12)}
.us-attach-asset:not(:disabled):hover{background:color-mix(in srgb,var(--us-action-bg) 90%,#000);box-shadow:inset 0 1px 0 #ffffff24,0 4px 8px #18181b1c,0 12px 22px -9px #18181b36;transform:translateY(-2px)}.us-attach-asset:not(:disabled):active{transform:translateY(0) scale(.995);box-shadow:inset 0 1px 3px #18181b33;transition-duration:.1s}
body[data-ds-dark-theme] .us-attach-asset{border-color:color-mix(in srgb,var(--us-action-bg) 85%,#fff);box-shadow:inset 0 1px 0 #ffffff30,0 5px 16px #0003}body[data-ds-dark-theme] .us-attach-asset:not(:disabled):hover{background:color-mix(in srgb,var(--us-action-bg) 85%,#fff)}
.us-workbench-empty{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;padding:32px 16px;color:var(--us-muted);font-size:12px;text-align:center;overflow-wrap:anywhere}.us-workbench-empty>svg{width:28px;height:28px;stroke-width:1.3}
.us-workbench-media .us-workbench-empty{color:var(--us-stage-muted)}.us-workbench-media .us-workbench-empty>svg{color:var(--us-stage-muted)}
.us-node-empty{max-width:360px;margin:auto;padding:30px 24px}.us-node-empty>strong{font-size:14px;font-weight:600;color:var(--us-stage-text)}.us-node-empty>span{max-width:280px;line-height:1.7}.us-node-empty .us-command{border:1px solid var(--us-stage-line);background:var(--us-stage-control);color:var(--us-stage-text);box-shadow:0 2px 5px #18181b08}.us-node-empty .us-command:hover{background:color-mix(in srgb,var(--us-stage-text) 5%,var(--us-stage-bg));transform:translateY(-2px)}

.us-agent-chat-heading{position:absolute;left:var(--us-workbench-panes);right:0;top:56px;display:flex;align-items:center;gap:8px;height:48px;padding:0 16px;border-bottom:1px solid var(--us-line);background:var(--us-surface);pointer-events:auto;font-size:13px;font-weight:600;animation:us-pane-in .48s 125ms var(--us-ease) backwards}
.us-agent-chat-heading>svg{width:26px;height:26px;padding:5px;border-radius:6px;background:var(--us-tile);color:var(--us-muted)}
.us-agent-chat-heading>span:first-of-type{flex:none;white-space:nowrap}
.us-chat-context{display:flex;align-items:center;gap:6px;min-width:0;max-width:min(46%,380px);margin-left:4px;padding:4px 7px;border:1px solid var(--us-line);border-radius:5px;background:var(--us-bg);font-size:10px;font-weight:400;transition:background-color .3s,border-color .3s}
.us-chat-context-label{color:var(--us-muted);white-space:nowrap}.us-chat-context strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:600;color:var(--us-node-tone);animation:us-context-in .32s var(--us-ease)}.us-chat-context>span:last-child{flex:none;white-space:nowrap;color:var(--us-muted);font-variant-numeric:tabular-nums}
.us-agent-picker{max-width:calc(100% - 64px);min-width:128px;box-shadow:var(--us-control-shadow);background:var(--us-bg);border-color:var(--us-line)}.us-agent-picker>svg:first-child{color:var(--us-muted)}.us-agent-picker select{max-width:100%;font-size:12px;font-weight:500;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
.us-workbench-notice{position:absolute;z-index:4;top:116px;right:16px;max-width:min(360px,calc(100% - 32px));display:flex;align-items:center;gap:8px;padding:8px 10px 8px 14px;border:1px solid color-mix(in srgb,var(--us-accent) 28%,var(--us-line));border-radius:8px;background:var(--us-surface);color:var(--us-text);box-shadow:var(--us-floating-shadow);pointer-events:auto;font-size:12px;animation:us-notice-in .36s var(--us-ease)}.us-workbench-notice>svg{color:var(--us-accent)}.us-workbench-notice[data-error=true]{border-color:color-mix(in srgb,var(--us-danger) 30%,var(--us-line));color:var(--us-danger)}.us-workbench-notice>span{overflow-wrap:anywhere}
.us-workbench-notice[data-closing=true]{pointer-events:none;animation:us-notice-out var(--us-exit-duration) ease-in forwards}
.us-workbench-tabs{display:none}

[data-us-agent-layout]{box-sizing:border-box!important;padding-top:104px!important;padding-left:var(--us-workbench-panes)!important;--dsh-chat-content-width:100%;--dsh-composer-card-max-width:100%;--dsh-composer-side-clearance:0px;background:var(--us-agent-canvas)!important}
[data-us-agent-layout] [data-conversation-scroll]{padding:0 14px!important;background:var(--us-agent-paper)}
[data-us-agent-layout][data-phase=hero] [data-conversation-scroll]{justify-content:flex-end!important}
[data-us-agent-layout] [data-composer-seat]{width:100%!important;padding:0 0 12px!important}
[data-us-agent-layout] [data-composer-seat]>div{width:100%;max-width:100%}
[data-us-agent-layout] [data-slot="conversation.hero.brand.mark"]{font-size:15px}
[data-us-agent-layout] .uro-hero-brand{font-size:16px;gap:8px}
[data-us-agent-layout] .uro-hero-brand>span:last-child{font-size:16px}
[data-us-agent-layout] .uro-brand-mark{width:24px!important;height:24px!important;color:var(--dsw-alias-brand-primary,var(--us-agent-accent))}
[data-us-agent-layout] [data-slot="conversation.session.header"]>div{max-width:100%}
[data-us-agent-layout=compact]{padding-left:0!important;padding-top:144px!important}
[data-us-agent-layout=compact]:not([data-us-agent-view=chat]){visibility:hidden}
[data-us-agent-layout=compact][data-us-agent-view=chat] [data-conversation-scroll]{animation:us-pane-in .4s var(--us-ease)}
.us-workbench[data-layout=compact] .us-workbench-header{gap:8px;padding:0 10px}.us-workbench[data-layout=compact] .us-agent-status,.us-workbench[data-layout=compact] .us-workbench-context,.us-workbench[data-layout=compact] .us-chat-context{display:none}
.us-workbench[data-layout=compact] .us-workbench-tabs{position:absolute;top:56px;left:0;right:0;height:40px;display:flex;align-items:stretch;gap:0;background:var(--us-surface);border-bottom:1px solid var(--us-line);pointer-events:auto}
.us-workbench-tabs::before,.us-workbench-tabs::after{content:'';position:absolute;left:0;bottom:-1px;width:calc(100%/3);height:2px;background:var(--us-accent);transition:transform .5s var(--us-spring);pointer-events:none}.us-workbench-tabs::before{top:0;bottom:0;height:auto;background:var(--us-selected);transition-timing-function:var(--us-ease)}.us-workbench[data-view=preview] .us-workbench-tabs::before,.us-workbench[data-view=preview] .us-workbench-tabs::after{transform:translateX(100%)}.us-workbench[data-view=chat] .us-workbench-tabs::before,.us-workbench[data-view=chat] .us-workbench-tabs::after{transform:translateX(200%)}
.us-workbench-tabs>button{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;flex:1;border:0;background:transparent;font-size:12px;color:var(--us-muted)}.us-workbench-tabs>button[aria-pressed=true]{color:var(--us-accent)}.us-workbench-tabs>button[aria-pressed=true]>svg{animation:us-node-select .4s var(--us-spring)}
.us-workbench[data-layout=compact] .us-workbench-panes{width:100%;top:96px;display:block;overflow:hidden}
.us-workbench[data-layout=compact] :is(.us-asset-panel,section.us-preview-panel){position:absolute;inset:0;height:100%;border-right:0;visibility:hidden;opacity:0;pointer-events:none;transform:translateX(-26px) scale(.99);animation:none;transition:opacity .24s,transform .46s var(--us-ease),visibility .46s}
.us-workbench[data-layout=compact] section.us-preview-panel{transform:translateX(26px) scale(.99)}
.us-workbench[data-layout=compact][data-view=assets] .us-asset-panel,.us-workbench[data-layout=compact][data-view=preview] section.us-preview-panel{z-index:1;visibility:visible;opacity:1;pointer-events:auto;transform:translateX(0)}
.us-workbench[data-layout=compact] .us-agent-chat-heading{left:0;top:96px;display:none}.us-workbench[data-layout=compact][data-view=chat] .us-agent-chat-heading{display:flex}
.us-workbench[data-layout=compact] .us-workbench-grid{grid-template-columns:repeat(auto-fill,minmax(88px,1fr))}.us-workbench[data-layout=compact] .us-storyboard{max-height:36%}.us-workbench[data-layout=compact] .us-mode-switch>button{padding:4px 7px;font-size:12px}.us-workbench[data-layout=compact] .us-workbench-brand{gap:6px}.us-workbench[data-layout=compact] .us-workbench-brand>strong{font-size:14px}
.us-workbench[data-layout=compact] .us-workbench-mark{width:25px;height:27px}.us-workbench[data-layout=compact] .us-workbench-mark svg{width:16px;height:16px}
.us-workbench[data-layout=compact] .us-workbench-notice{top:156px;right:12px;max-width:calc(100% - 24px)}
.us-workbench[data-layout][data-view] dialog.us-preview-panel{position:fixed;inset:16px;width:auto;height:auto!important;max-width:none;max-height:none;margin:0;padding:0;color:var(--us-text);border:1px solid var(--us-line);border-radius:8px;display:flex!important;box-shadow:var(--us-dialog-shadow);animation:none;transform-origin:center}
.us-preview-panel::backdrop{background:#101014a3;backdrop-filter:blur(5px);animation:us-backdrop .28s ease-out}
.us-workbench[data-layout][data-view] dialog.us-preview-panel[data-closing=true]{pointer-events:none}
.us-workbench dialog.us-preview-panel[data-closing=true] *{pointer-events:none!important}
.us-preview-panel[data-closing=true]::backdrop{animation:us-backdrop-out var(--us-preview-exit) ease-in forwards}

@keyframes us-header-in{from{opacity:0;transform:translateY(-5px)}to{opacity:1;transform:translateY(0)}}
@keyframes us-pane-in{from{opacity:0;translate:0 14px}to{opacity:1;translate:0 0}}
@keyframes us-item-in{from{opacity:0;translate:0 12px}to{opacity:1;translate:0 0}}
@keyframes us-context-in{from{opacity:0;translate:-4px 0}to{opacity:1;translate:0 0}}
@keyframes us-frame-in{from{opacity:0;transform:translateX(var(--us-frame-enter,24px)) scale(1.035)}to{opacity:1;transform:translateX(0) scale(1)}}
@keyframes us-frame-out{from{opacity:1;transform:translateX(0) scale(1)}to{opacity:0;transform:translateX(var(--us-frame-exit,-16px)) scale(.98)}}
@keyframes us-notice-in{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
@keyframes us-notice-out{to{opacity:0;transform:translateY(-4px)}}
@keyframes us-status-pulse{0%{opacity:.7;transform:scale(.5)}100%{opacity:0;transform:scale(1.5)}}
@keyframes us-node-select{0%{transform:scale(.9) rotate(-6deg)}65%{transform:scale(1.08) rotate(2deg)}100%{transform:scale(1) rotate(0)}}
@keyframes us-sheen{from{transform:translateX(-160%) skewX(-12deg)}to{transform:translateX(160%) skewX(-12deg)}}
@keyframes us-selection-ring{from{opacity:.65;transform:scale(.96)}to{opacity:0;transform:scale(1.16)}}
@keyframes us-run-scan{0%{opacity:0;transform:translateX(0) scaleX(.02)}20%{opacity:.7}70%{opacity:.5;transform:translateX(65%) scaleX(.35)}100%{opacity:0;transform:translateX(98%) scaleX(.02)}}
@media(hover:hover) and (pointer:fine){
  .us-story-node:hover .us-story-node-icon{transform:scale(1.08) rotate(-3deg)}
  .us-workbench-asset:hover .us-workbench-thumb{transform:translateY(-6px) scale(1.02);box-shadow:var(--us-raised-shadow)}
  .us-workbench-asset:hover .us-workbench-thumb>img{transform:scale(1.075)}
  .us-workbench-asset:hover .us-workbench-thumb::after,.us-attach-asset:not(:disabled):hover::after{animation:us-sheen .72s var(--us-ease)}
  .us-workbench-asset:active .us-workbench-thumb{transform:translateY(-1px) scale(.98)}
  .us-version-strip>div:has(button:hover)>button{opacity:.7;transform:translateY(1px) scale(.96)}
  .us-version-strip>div>button:has(+button:hover),.us-version-strip>div>button:hover+button{opacity:1;transform:translateY(-1px) scale(1.02)}
  .us-version-strip>div>button:hover{opacity:1;transform:translateY(-3px) scale(1.09);z-index:3;box-shadow:var(--us-raised-shadow)}
  .us-version-strip>div>button:active{transform:translateY(-1px) scale(.98)}
  .us-attach-asset:not(:disabled):hover>svg:not(.us-spin){transform:translateY(-1px) rotate(-12deg) scale(1.12)}
  .us-preview-tools [data-fullscreen]:not(:disabled):hover>svg{transform:scale(1.15)}
  .us-preview-tools [data-fullscreen]>svg{transition:transform .4s var(--us-spring)}
}
@media(max-width:1400px){.us-chat-context-label{display:none}.us-chat-context{margin-left:0;gap:4px;padding-inline:5px}.us-agent-chat-heading{gap:6px;padding-inline:12px}}
@media(max-height:520px){
  .us-workbench .us-pane-header{height:40px;min-height:40px}
  .us-workbench .us-workbench-media{min-height:48px;margin-bottom:8px}
  .us-workbench .us-preview-toolbar{min-height:36px;padding-block:0}
  .us-workbench .us-preview-info{min-height:0;max-height:36%;gap:6px;padding:8px 12px}
  .us-workbench .us-preview-details{flex:1;gap:6px;overflow:auto;padding:2px 4px 4px 2px;scrollbar-width:thin}
  .us-workbench .us-attach-asset{flex:none}
  .us-workbench .us-asset-name-input{min-height:24px}
  .us-workbench .us-version-strip{min-height:44px;padding-bottom:4px}
  .us-workbench .us-version-strip>div{padding-block:4px}
  .us-workbench .us-version-strip button{height:32px;min-width:48px}
  .us-workbench .us-version-strip button>span{width:26px;height:26px}
}
@media(max-height:520px) and (min-width:680px){
  .us-workbench[data-layout=compact] section.us-preview-panel,.us-workbench[data-layout][data-view] dialog.us-preview-panel{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(250px,.7fr);grid-template-rows:40px 40px minmax(0,1fr);overflow:hidden}
  :is(.us-workbench[data-layout=compact] section.us-preview-panel,.us-workbench dialog.us-preview-panel)>.us-pane-header{grid-area:1/1/2/3}
  :is(.us-workbench[data-layout=compact] section.us-preview-panel,.us-workbench dialog.us-preview-panel)>.us-preview-toolbar{grid-area:2/1/3/2;padding-inline:12px}
  :is(.us-workbench[data-layout=compact] section.us-preview-panel,.us-workbench dialog.us-preview-panel)>.us-version-strip{grid-area:2/2/3/3;min-height:0;padding:0 12px;gap:8px}
  :is(.us-workbench[data-layout=compact] section.us-preview-panel,.us-workbench dialog.us-preview-panel)>.us-workbench-media{grid-area:3/1/4/2;min-height:0;margin:4px 12px 12px}
  :is(.us-workbench[data-layout=compact] section.us-preview-panel,.us-workbench dialog.us-preview-panel)>.us-preview-info{grid-area:3/2/4/3;max-height:none;border-top:0;border-left:1px solid var(--us-line)}
}
@media(max-width:380px){.us-workbench-brand .us-workbench-mark{display:none}.us-workbench[data-layout=compact] .us-workbench-header{gap:5px;padding:0 7px}.us-workbench-header>.us-icon{width:26px}.us-workbench .us-mode-switch{gap:0;padding:2px}.us-workbench .us-mode-switch>button{gap:4px}.us-preview-toolbar{padding-inline:12px}.us-preview-source{gap:4px;font-size:10px}.us-workbench-media{margin-inline:12px}}
@media(prefers-reduced-motion:reduce){.us-workbench *,.us-workbench *::before,.us-workbench *::after,.us-workbench *::backdrop,[data-us-agent-layout] [data-conversation-scroll]{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
@media(prefers-reduced-motion:reduce){.us-workbench :is(.us-workbench-thumb,.us-story-node-icon,.us-version-strip button,.us-attach-asset>svg){transform:none!important}.us-workbench[data-running=true] .us-workbench-header::after{opacity:.5;transform:scaleX(1)}}
`
