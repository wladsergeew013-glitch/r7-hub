'use strict';

// Tools from catalog.js share one plugin GUID and display controls.
function createHub(tools) {
  let current;
  const entries = tools.map(tool => {
    const button = document.createElement('button');
    button.dataset.tool = tool.id;
    const title = document.createElement('b');
    title.textContent = tool.title;
    const detail = document.createElement('span');
    detail.textContent = tool.description;
    button.append(title,detail);
    button.onclick = () => {
      if (current !== tool) {
        current?.leave?.();
        current = tool;
        tool.open();
      }
      show(false);
    };
    $('tools').append(button);
    return {button,tool,detail};
  });
  function show(visible) {
    $('hub').hidden = !visible;
    $('home').hidden = visible;
    $('arcadeHeader').hidden = visible;
    $('tips').hidden = visible;
    for (const {button,tool,detail} of entries) {
      button.disabled = !tool.open || (tool!==current && !!current?.busy?.());
      detail.textContent = tool===current ? 'Вернуться' : tool.description;
    }
    $('busy').hidden = !current?.busy?.();
    layout.refresh();
  }
  $('home').onclick = () => {current?.onMenu?.();show(true)};
  show(true);
  return {refresh:()=>{if (!$('hub').hidden) show(true)}};
}
