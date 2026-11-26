'use strict';

// Keep the first WebView frame in the same color scheme as the Android window.
const startupDark = window.Android?.startupDark?.() ?? matchMedia('(prefers-color-scheme: dark)').matches;
document.documentElement.dataset.startupTheme=startupDark?'dark':'light';
document.documentElement.dataset.startupTape=window.Android?.startupTapeTheme?.()||"studio";

const insetProperties=['--safe-left','--safe-top','--safe-right','--safe-bottom'];
window.applyAppInsets=(left,top,right,bottom,keyboard)=>{
  const root=document.documentElement, density=window.devicePixelRatio||1;
  let changed=false;
  [left,top,right,bottom].forEach((inset,index)=>{
    const name=insetProperties[index], value=inset/density+'px';
    if(root.style.getPropertyValue(name)===value)return;
    root.style.setProperty(name,value);
    changed=true;
  });
  if(document.body&&document.body.classList.contains('keyboard-open')!==keyboard){
    document.body.classList.toggle('keyboard-open',keyboard);
    changed=true;
  }
  if(changed)window.dispatchEvent(new Event('app-insets-change'));
};
if(window.Android?.startupInsets)window.applyAppInsets(...JSON.parse(Android.startupInsets()));
