'use strict';

// Keep the original iframe mounted when switching between panel and window.
// Only apply these layout overrides to the desktop editor's active plugin.
function desktopPanel(owner) {
  try {
    const host = owner.parent;
    const frame = owner.frameElement;
    const panel = frame?.closest('#left-panel-plugins');
    const menu = panel?.closest('#left-menu');
    const rightMenu = host.document.querySelector('#right-menu');
    const header = panel?.querySelector('#current-plugin-header');
    const events = host.Common?.NotificationCenter;
    if (!menu || !header || !events?.trigger || !frame.closest('#current-plugin-frame')) return null;
    const style = host.document.createElement('style');
    let position, drag;
    const observer = host.ResizeObserver && new host.ResizeObserver(fit);
    const resize = () => events.trigger('layout:changed','leftmenu');
    function move(x, y) {
      // R7 paints the ribbon above the plugin layer. Keep the title reachable.
      const bounds = menu.getBoundingClientRect();
      const top = Math.max(0, bounds.top);
      const bottom = Math.min(host.innerHeight,bounds.bottom || host.innerHeight);
      const right = rightMenu?.getBoundingClientRect().left || host.innerWidth;
      const w = Math.min(780, right - 16);
      const h = Math.min(570, Math.max(180,bottom-top-16));
      position = {
        x: Math.max(0, Math.min(x ?? (right-w)/2, right - w)),
        y: Math.max(top, Math.min(y ?? (top+bottom-h)/2, bottom - h))
      };
      style.textContent = `
        #left-menu {width:40px!important}
        #left-menu #left-panel-plugins {
          position:fixed!important;z-index:100;left:${position.x}px;top:${position.y}px;
          width:${w}px!important;height:${h}px!important;background:#10141b;
          border-radius:8px;overflow:hidden;box-shadow:0 10px 38px #09111d66
        }
        #left-panel-plugins #current-plugin-header {
          cursor:move;touch-action:none;user-select:none;background:#202936;color:#fff
        }
        #current-plugin-header label {color:white!important;cursor:move}
        #current-plugin-header .close {filter:brightness(0) invert(1)}
      `;
    }
    function fit() {
      move(position?.x, position?.y);
    }
    function down(e) {
      if (e.button || e.target.closest('#id-plugin-close,button')) return;
      e.preventDefault();
      header.setPointerCapture(e.pointerId);
      drag = {x:e.clientX-position.x, y:e.clientY-position.y};
    }
    function slide(e) {
      if (drag) move(e.clientX-drag.x, e.clientY-drag.y);
    }
    function release() {drag = null}
    function reset() {
      observer?.disconnect();
      host.removeEventListener('resize', fit);
      header.removeEventListener('pointerdown', down);
      header.removeEventListener('pointermove', slide);
      header.removeEventListener('lostpointercapture', release);
      drag = null;
      style.remove();
    }
    function apply(mode) {
      const changed = style.isConnected;
      reset();
      if (mode === 'window') {
        fit();
        header.addEventListener('pointerdown', down);
        header.addEventListener('pointermove', slide);
        header.addEventListener('lostpointercapture', release);
        host.addEventListener('resize', fit);
        observer?.observe(menu);
        if (rightMenu) observer?.observe(rightMenu);
      } else if (mode === 'folded') {
        // Keep the emulator viewport and its animation callbacks alive behind the strip.
        style.textContent = `
          #left-menu {width:40px!important}
          #left-menu #left-panel-plugins {
            position:fixed!important;z-index:100;left:48px;bottom:32px;
            width:208px!important;height:38px!important;overflow:hidden;
            border-radius:7px;box-shadow:0 3px 14px #08101b55
          }
          #left-panel-plugins #current-plugin-header {display:none!important}
          #left-panel-plugins #current-plugin-box,
          #left-panel-plugins #current-plugin-frame {
            top:0!important;height:100%!important;width:100%!important;padding:0!important
          }
        `;
      }
      if (mode === 'window' || mode === 'folded') host.document.head.append(style);
      if (changed || style.isConnected) resize();
    }
    // Use the existing title bar, preserving native close when in the catalog.
    let detach;
    function caption(name, onClose, onFold, onMode, floating) {
      detach?.();
      detach=null;
      const title=header.querySelector('label');
      const close=header.querySelector('#id-plugin-close');
      if (!name || !title || !close) return false;
      const old=title.textContent, oldStyle=title.getAttribute('style');
      const group=host.document.createElement('span');
      group.style.cssText='position:absolute;right:32px;top:50%;transform:translateY(-50%);display:flex;gap:2px';
      function button(text, label, action) {
        const b=host.document.createElement('button');
        b.type='button';
        b.title=label;
        b.setAttribute('aria-label',label);
        b.textContent=text;
        b.style.cssText='background:transparent;color:inherit;cursor:pointer;font:17px/22px Arial;width:24px;padding:0;border:0;border-radius:4px';
        b.onclick=action;
        group.append(b);
      }
      if (onMode) button(floating?'◧':'□',floating?'В панель':'В окно',onMode);
      button('−','Свернуть',onFold);
      header.append(group);
      title.textContent=name;
      title.style.cssText+=';max-width:calc(100% - 104px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      function back(event) {
        event.stopImmediatePropagation();
        event.preventDefault();
        onClose();
      }
      close.addEventListener('click',back,true);
      detach=()=>{
        close.removeEventListener('click',back,true);
        group.remove();
        if(title.textContent===name) title.textContent=old;
        if(oldStyle===null) title.removeAttribute('style');
        else title.setAttribute('style',oldStyle);
      };
      return true;
    }
    function cleanup() {
      caption();
      if (style.isConnected) {
        reset();
        resize();
      }
    }
    owner.addEventListener('pagehide',cleanup);
    owner.addEventListener('unload',cleanup);
    return {apply,caption};
  } catch {return null}
}
