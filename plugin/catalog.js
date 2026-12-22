'use strict';
hub=createHub([
  {id:'arcade',title:'R7 Arcade',description:'Doom / DOS, Сектор 7 и NES',
    open:()=>switchTab('dos'),onMenu:()=>pause(),busy:()=>!$('running').hidden},
  {id:'glossary',title:'Глоссарий',description:'В разработке'},
  {id:'bench',title:'Тест графики',description:'Canvas 2D и WebGL до 4K',
    open:()=>switchTab('bench'),leave:()=>lab?.leave()}
]);
if(window.Asc && window.Asc.plugin) {
  window.Asc.plugin.init=()=>{layout.initialize();window.focus()};
  window.Asc.plugin.button=()=>window.Asc.plugin.executeCommand('close','');
}
