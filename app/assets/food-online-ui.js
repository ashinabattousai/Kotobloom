'use strict';

const foodOnlineRequests=requestQueue(9500);
let foodPicker = null;
const offSearchTimes=[];

const offlineFoodSources={
  'food-tw-fda-data':'TW_FDA_FOODS',
  'food-catalog-extra':'FOOD_CATALOG_EXTRA',
  'food-usda-data':'USDA_FOODS'
};
async function loadOfflineFoods() {
  const results=await Promise.allSettled(Object.entries(offlineFoodSources).map(async ([script,variable])=>{
    await loadAssetScript(script);
    const rows=window[variable];
    if(!Array.isArray(rows))throw Error('Catalog unavailable');
    return rows;
  }));
  const foods=results.flatMap(result=>result.status==='fulfilled'?result.value:[]);
  return {foods,unavailable:results.some(result=>result.status==='rejected')};
}

function openFoodDatabase(url) {
  if (native && typeof Android.openExternal === 'function') Android.openExternal(url);
  else window.open(url,'_blank','noopener,noreferrer');
}

function receiveFoodOnline(response) {
  foodOnlineRequests.receive(response?.token,response);
}

function canInstallFoodPack() {
  return native && typeof Android.searchOfflineFood==='function' && typeof Android.chooseFoodPack==='function'
    && typeof Android.hasOfflineFoodPack==='function';
}

function hasOfflineFoodPack() {
  return canInstallFoodPack() && Android.hasOfflineFoodPack();
}

function offlineFoodRows(response) {
  const rows=response?.data?.foods;
  if(!Array.isArray(rows))return [];
  return rows.flatMap(raw=>{
    const food=FoodDiary.cleanFood(FoodOnline.localize(raw));
    return food?[{...food,lookupBarcode:raw.lookupBarcode,food}]:[];
  });
}

function requestFoodOnline(kind,query,page,finish) {
  if(kind==='pack'&&!hasOfflineFoodPack()){
    finish({kind:'not-configured'});
    return;
  }
  if(kind==='off'){
    const now=Date.now();
    while(offSearchTimes.length&&now-offSearchTimes[0]>=60000)offSearchTimes.shift();
    if(offSearchTimes.length>=10){
      finish({status:429,retryAfter:Math.ceil((60000-now+offSearchTimes[0])/1000)});
      return;
    }
    offSearchTimes.push(now);
  }
  const android= native && typeof Android.searchFood === 'function';
  const url = kind==='pack' ? null : FoodOnline.requestUrl(kind,query,page,{demoKey:!android||typeof Android.saveFoodKey!=='function'});
  const token = newFoodId('food-search');
  const failure = {token,status:0,kind:'timeout'};
  const sent = foodOnlineRequests.send(token,finish,failure,()=>{
    if (kind==='pack') Android.searchOfflineFood(token,query,page);
    else if (android) Android.searchFood(token,url);
    else fetch(url,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout?.(8000)})
      .then(async response=>response.ok?{token,data:await response.json()}:{token,status:response.status})
      .catch(error=>({...failure,kind:error?.name==='TimeoutError'?'timeout':'network'})).then(receiveFoodOnline);
  });
  if(!sent)finish(failure);
}

// Share in-flight work between search, quick capture and correction. Cache only successful public responses.
const foodLookups=new Map(), foodLookupWait=[];
let activeFoodLookups=0;
function drainFoodLookups(){
  while(activeFoodLookups<2&&foodLookupWait.length){
    const job=foodLookupWait.shift();
    if(Date.now()-job.created>8000){job.finish({rows:[],kind:'timeout'});continue;}
    activeFoodLookups++;
    job.send(result=>{
      activeFoodLookups--;
      job.finish(result);
      drainFoodLookups();
    });
  }
}

function lookupFoodSource(kind,query,page=1){
  if(!query)return Promise.resolve({rows:[]});
  const key=JSON.stringify([kind,query.normalize('NFKC').toLowerCase().trim(),page]);
  const existing=foodLookups.get(key);
  if(existing?.expires>Date.now())return existing.promise;
  if(foodLookupWait.length>=8)return Promise.resolve({rows:[],kind:'busy'});
  for(const [stale,job] of foodLookups)if(job.expires<=Date.now())foodLookups.delete(stale);
  const job={created:Date.now(),expires:Infinity};
  job.promise=new Promise(resolve=>{
    job.finish=result=>{
      if(kind==='pack'||result.kind) foodLookups.delete(key);
      else job.expires=Date.now()+120000;
      resolve(result);
    };
  });
  job.send=finish=>{
    try{
      requestFoodOnline(kind,query,page,response=>{
        try{
          if(!response.data)return finish({rows:[],kind:response.status===404?'':response.kind||'network',...response});
          if(kind==='pack')return finish({rows:offlineFoodRows(response),more:response.data.more});
          if(kind==='off-detail'){
            const row=FoodOnline.offProduct(response.data.product,query);
            return finish({rows:row?[row]:[]});
          }
          const result=FoodOnline.results(kind,response.data);
          finish({rows:result.matches,more:result.pageCount>page});
        }catch{finish({rows:[],kind:'parse'});}
      });
    }catch{finish({rows:[],kind:'network'});}
  };
  foodLookups.set(key,job);
  foodLookupWait.push(job);
  drainFoodLookups();
  return job.promise;
}

function foodLibraryCandidates(diary,foods,historyOnly=false){
  const history=diary.entries.filter(entry=>!entry.foodStatus&&entry.food.kcal!=null)
    .slice().reverse().map(entry=>entry.food);
  if(historyOnly)return FoodDiary.rankFoods(history,'');
  return [...history,...diary.foods,...foods];
}

function foodOnlineError({status,kind,retryAfter}) {
  if (status===429) return Number.isInteger(retryAfter)&&retryAfter>0
    ? `查询次数达到上限。请在 ${retryAfter} 秒后重试。` : '查询次数达到数据源上限。稍后重试，或打开官网查找。';
  if (status===404) return '这个商品目前无法查看。可以打开原始资料核对。';
  if (status===401 || status===403) return '数据源拒绝了请求。可在官网查看该资料。';
  if (kind==='timeout') return '等待数据源超时。已保留本机结果。';
  if (kind==='dns' || kind==='network') return '网络暂不可用。已保留本机结果。';
  if (kind==='tls') return '无法与数据源建立安全连接。';
  if (kind==='too-large' || kind==='parse') return '数据源返回的结果暂不可读。';
  if (kind==='forbidden-host') return '该数据源地址不可用。';
  if (kind==='busy') return '正在处理其他查询，请稍后再试。';
  return '暂时未取得在线结果。请检查网络后重试。';
}

function foodReference(food) {
  if(food.estimatedNutrients?.includes('kcal')&&food.serving?.includes('≈'))return esc(food.serving);
  return food.basis==='serving' ? (food.serving?'每份 '+esc(food.serving):'每 1 '+esc(food.unit))
    : (food.basis==='100ml'?'每 100 mL':'每 100 g');
}

function foodSearchRow(food, action, detail, label='') {
  return '<button class="food-row" data-action="'+action+'" data-value="'+esc(food.id)+'"><span>'+
    (food.zh||food.ja||food.en?foodNames(food):'<strong>商品 '+esc(food.id.slice(4))+'</strong>')+
    (food.brand?'<small class="food-names">'+esc(food.brand)+'</small>':'')+
    '</span><span class="food-row-values">'+(label?'<strong>'+label+'</strong>':'')+
    '<small>'+detail+'</small></span></button>';
}

function showFoodKeySettings(origin) {
  const configured=Android.hasFoodKey();
  foodDialog('<h2>USDA API 密钥</h2><p class="sub">'+(configured?'已在此设备配置私人密钥。':'当前使用有请求限额的公开试用额度。')+
    '</p><form id="food-key-form"><label for="food-key">API 密钥</label><input type="password" id="food-key" maxlength="128" autocomplete="new-password" required>'+
    '<p class="sub">密钥加密保存在这台设备，由 Android 发送到 USDA。</p><output role="status"></output><div class="actions"><button class="btn" type="submit">保存密钥</button>'+
    (configured?'<button class="btn secondary" type="button" id="food-key-clear">使用公开额度</button>':'')+
    '<button class="btn secondary" type="button" id="food-key-back">返回搜索</button></div></form>');
  const back=()=>drawFoodPicker(selectedMeal,origin.query,origin);
  const form=$('#food-key-form');
  const saveKey=key=>{
    const error=Android.saveFoodKey(key);
    if(error){form.querySelector('output').textContent=error;return;}
    back();
  };
  form.onsubmit=event=>{event.preventDefault();saveKey($('#food-key').value.trim());};
  $('#food-key-clear')?.addEventListener('click',()=>saveKey(''));
  $('#food-key-back').onclick=back;
}

function receiveFoodPack(result) {
  const panel=$('#food-pack-panel');
  if(!panel){
    if(result.total) toast('离线食物库已安装。');
    if(result.error) toast(result.error);
    return;
  }
  const published=panel.querySelector('#food-pack-published'), info=panel.querySelector('#food-pack-published-info');
  if(result.releaseStatus&&published){
    const available=result.releaseStatus==='ready';
    const checking=result.releaseStatus==='checking';
    published.dataset.available=checking?'checking':String(available);
    info.textContent=available?'下载约 '+Math.round(result.size/1e6).toLocaleString()+' MB · 安装后约 '+
      (result.installedSize/1e9).toLocaleString(undefined,{maximumFractionDigits:2})+' GB':
      checking?'正在检查下载渠道…':result.releaseStatus==='unpublished'?'公开数据包暂未提供。':'暂时无法检查公开数据包。';
    published.textContent=available?(hasOfflineFoodPack()?'下载并更新':'一键下载并安装'):'重新检查';
    published.disabled=checking||Android.isInstallingFoodPack();
    return;
  }
  const status=panel.querySelector('[role=status]');
  const install=panel.querySelector('#food-pack-install');
  const remove=panel.querySelector('#food-pack-remove');
  const downloading=Number.isFinite(result.downloaded);
  const working=downloading||Number.isFinite(result.bytes);
  install.disabled=working;
  const download=panel.querySelector('#food-pack-download');
  if(download)download.disabled=working;
  if(published)published.disabled=working||published.dataset.available==='checking';
  remove.disabled=working||!hasOfflineFoodPack();
  if(downloading){
    status.textContent='正在下载，已接收 '+Math.floor(result.downloaded/1e6).toLocaleString()+' MB';
  }else if(working){
    status.textContent=result.bytes<0?'正在校验索引…':result.bytes===0?'正在安装…':
      '正在安装，已写入 '+Math.round(result.bytes/1048576).toLocaleString()+' MB';
  }else if(result.total){
    status.textContent='已安装 · '+result.total.toLocaleString()+' 条食物记录';
  }else if(result.error){
    status.textContent=result.error;
  }else{
    status.textContent=hasOfflineFoodPack()?'已安装，可离线搜索。':'尚未安装。';
  }
  install.textContent=hasOfflineFoodPack()?'选择数据包更新':'选择已下载的数据包';
  if(published?.dataset.available==='true')published.textContent=hasOfflineFoodPack()?'下载并更新':'一键下载并安装';
}

function showFoodPackSettings(origin) {
  const publicDownload=typeof Android.checkPublishedFoodPack==='function'&&typeof Android.downloadPublishedFoodPack==='function';
  foodDialog('<h2>离线食物库</h2><div id="food-pack-panel">'+
    '<p class="sub">装好后，手动搜索和 AI 速记可以离线查食物。</p>'+
    (publicDownload?'<button class="btn" type="button" id="food-pack-published" disabled>正在检查</button>'+
      '<p class="sub" id="food-pack-published-info" aria-live="polite"></p>':'')+
    (typeof Android.downloadFoodPack==='function'?'<details class="food-search-more"><summary>使用自己的下载链接</summary><form id="food-pack-download-form"><label for="food-pack-url">数据包下载链接</label>'+
      '<input type="url" id="food-pack-url" placeholder="https://…" maxlength="4096" required>'+
      '<button class="btn" type="submit" id="food-pack-download">下载并安装</button></form></details>':'')+
    '<p class="sub" role="status"></p><div class="actions"><button class="btn" type="button" id="food-pack-install"></button>'+
    '<button class="btn secondary" type="button" id="food-pack-remove">移除数据包</button>'+
    '<button class="small-link" type="button" id="food-pack-back">返回搜索</button></div></div>');
  const choose=$('#food-pack-install'), remove=$('#food-pack-remove');
  choose.onclick=()=>{
    choose.disabled=true;
    remove.disabled=true;
    Android.chooseFoodPack();
  };
  const form=$('#food-pack-download-form');
  if(form)form.onsubmit=event=>{
    event.preventDefault();
    const input=$('#food-pack-url');
    let address;
    try { address=new URL(input.value.trim()); }catch{}
    if(address?.protocol!=='https:'||address.username||address.password||address.hash){
      $('#food-pack-panel [role=status]').textContent='请输入完整的 HTTPS 数据包下载链接。';
      return;
    }
    receiveFoodPack({bytes:0});
    Android.downloadFoodPack(address.href);
  };
  remove.onclick=()=>{if(confirm('移除下载的离线食物库？已经保存的饮食记录会保留。'))Android.removeFoodPack();};
  $('#food-pack-back').onclick=()=>drawFoodPicker(selectedMeal,origin.query,origin);
  receiveFoodPack(Android.isInstallingFoodPack()?{bytes:0}:{});
  if(publicDownload){
    const published=$('#food-pack-published');
    const check=()=>{receiveFoodPack({releaseStatus:'checking'});Android.checkPublishedFoodPack();};
    published.onclick=()=>{
      if(published.dataset.available!=='true')return check();
      receiveFoodPack({downloaded:0});
      Android.downloadPublishedFoodPack();
    };
    check();
  }
}

function mountFoodPicker(query='', initial=null) {
  const builtIn=[...FoodOnline.references,...CHINA_FOOD_CATALOG,...PANTRY_FOODS,...FOOD_CATALOG];
  const recent=foodLibraryCandidates(state.foodDiary,[],true);
  let available=foodLibraryCandidates(state.foodDiary,builtIn);
  const picker={query,local:new Map(),...initial};
  foodPicker=picker;
  foodDialog('<h2>记食物</h2><form id="food-find-form"><label for="food-find">搜索食物</label>'+
    '<input type="search" id="food-find" maxlength="100" autocomplete="off" enterkeyhint="search" placeholder="菜名、品牌或条码"></form>'+
    '<details class="food-search-more"><summary>更多方式</summary>'+
    '<div class="food-source-links"><button class="small-link" data-action="food-manual">手填食物或包装标签</button>'+
    '<button class="small-link" id="food-recipe">按配方估算</button>'+
    '<button class="small-link" id="food-pack-settings" hidden>管理离线食物库</button>'+
    '<button class="small-link" id="food-key-settings" hidden>设置 USDA 密钥</button>'+
    '<button class="small-link" id="food-open-off">Open Food Facts</button>'+
    '<button class="small-link" id="food-open-usda">USDA 食品资料</button>'+
    '<button class="small-link" id="food-open-tfda">台湾食品营养资料</button>'+
    '<button class="small-link" id="food-open-japan">日本食品成分库</button></div></details>'+
    '<p id="food-result-count" class="sub food-search-status" role="status"></p>'+
    '<div id="food-results" class="food-search-results"></div>'+
    '<button type="button" class="small-link" id="food-more-results" hidden>显示更多结果</button>'+
    '<button type="button" class="small-link" id="food-original-results" hidden>显示原文结果</button>');
  const input=$('#food-find'),box=$('#food-results'),status=$('#food-result-count');
  const more=$('#food-more-results'), original=$('#food-original-results');
  let showOriginals=false;
  let generation=0,timer,typing=false,loading=false,trouble='',offlineIncomplete=false;
  let remote=[],pack=[],visible=16,packPage=1,packMore=false;
  let remotePage=1,remoteSources=[];
  input.value=picker.query;
  const current=version=>version===generation&&foodPicker===picker&&box.isConnected&&$('#modal').open;
  const matches=()=>FoodDiary.rankFoods(available,picker.query.trim());
  function hasUsable(local,term){
    return local.some(food=>food.kcal!=null&&(FoodDiary.sameBarcode(term,food.barcode)||FoodDiary.exactFood(food,term)));
  }
  function draw(){
    const term=picker.query.trim();
    const local=term?matches():recent;
    const usable=local.some(food=>food.kcal!=null)||pack.some(food=>food.kcal!=null)||remote.some(row=>row.food?.kcal!=null);
    const remoteFoods=remote.map(row=>row.food&&FoodOnline.localize(row.food)).filter(Boolean);
    const byId=new Map();
    const detailsKey=food=>JSON.stringify([food.id,food.basis,food.unit,food.serving,food.kcal]);
    for(const food of [...local,...pack,...remoteFoods])if(!byId.has(detailsKey(food)))byId.set(detailsKey(food),food);
    const ranked=term?FoodDiary.rankFoods([...byId.values()],term):local;
    const searchable=term?new Set(FoodDiary.search([...byId.values()],term)):new Set(local);
    const direct=[...ranked,...[...byId.values()].filter(food=>!searchable.has(food))];
    const related=hasUsable(direct,term)?[]:FoodOnline.relatedFoods(term);
    const foreign=food=>!(food.zh||food.zhHant);
    const preferChinese=/\p{Script=Han}/u.test(term)&&(related.length>0||direct.some(food=>!foreign(food)&&food.kcal!=null));
    const all=[...direct,...related.filter(food=>!direct.some(row=>row.id===food.id))];
    const filtered=preferChinese&&!showOriginals?all.filter(food=>!foreign(food)):all;
    const used=new Set();
    picker.local=new Map(available.map(food=>[food.id,food]));
    const descriptions=[...new Map(remote.filter(row=>!row.food&&!all.some(food=>food.id===row.id)).map(row=>[row.id,row])).values()];
    picker.external=new Map(descriptions.map(row=>[row.id,row]));
    const visibleDescriptions=preferChinese&&!showOriginals?descriptions.filter(row=>!foreign(FoodOnline.localize(row))):descriptions;
    const rows=filtered.slice(0,visible).map((food,index)=>{
      const key=used.has(food.id)?'food-result-'+index:food.id;
      used.add(food.id);
      picker.local.set(key,food);
      return foodSearchRow({...food,id:key},'food-select',foodReference(food)+(related.some(row=>row.id===food.id)?' · 参考':''),foodEnergyLabel(food.kcal,foodEnergyEstimated(food)));
    }).concat(visibleDescriptions.slice(0,Math.max(0,visible-filtered.length)).map(row=>foodSearchRow(row,'food-online-item','查看原始资料','资料缺失')));
    box.innerHTML=rows.join('');
    more.hidden=filtered.length+visibleDescriptions.length<=visible&&!packMore&&!remoteSources.length;
    original.hidden=!preferChinese||(!all.some(foreign)&&!descriptions.some(row=>foreign(FoodOnline.localize(row))));
    original.textContent=showOriginals?'收起仅有原文的结果':'显示仅有原文的结果';
    more.disabled=loading;
    status.textContent=!term?(rows.length?'最近使用':'输入食物名称、品牌或条码开始搜索。')
      : loading?(rows.length?'正在补查食物资料…':'正在搜索…')
      : related.length?'暂无同款营养资料，以下是鸡块参考。'
      : trouble?trouble
      : !rows.length?(offlineIncomplete?'部分内置资料未能读取。':'没有匹配资料。')
      : !usable?'找到同名条目，热量资料待补。':'';
  }
  function onlineSources(term){
    const barcode=FoodOnline.barcodeQuery(term);
    if(barcode)return [['off-detail',barcode]];
    const english=FoodOnline.usdaQuery(term,available);
    if(FoodOnline.popcornQuery(term))return [['off','popcorn'],['usda','popcorn air popped'],['usda','popcorn oil popped']];
    const sources=english?[['usda',english]]:[];
    if(native&&typeof Android.searchFood==='function')sources.push(['off',term]);
    return sources;
  }
  async function search(version,append=false){
    const term=picker.query.trim();
    if(!term||!current(version))return;
    const local=matches();
    const online=navigator.onLine!==false;
    loading=true;
    trouble='';
    draw();
    const morePack=hasOfflineFoodPack()&&(!append||packMore);
    const packResult=morePack?await lookupFoodSource('pack',term,append?packPage+1:1):null;
    if(!current(version))return;
    if(packResult){
      if(append)packPage++;
      packMore=!!packResult.more&&packPage<20;
      pack.push(...packResult.rows.map(row=>row.food));
      draw();
    }
    const sources=append?remoteSources:!hasUsable([...local,...pack],term)||FoodOnline.popcornQuery(term)?onlineSources(term):[];
    if(!online&&sources.length)trouble='当前离线，已显示本机资料。';
    else if(sources.length){
      const page=append?++remotePage:1;
      const results=await Promise.all(sources.map(([kind,word])=>lookupFoodSource(kind,word,page)));
      if(!current(version))return;
      remoteSources=sources.filter((_,index)=>results[index].more&&page<20);
      for(const result of results)remote.push(...result.rows);
      if(results.every(result=>result.kind)&&!hasUsable([...local,...pack],term)){
        trouble=results.some(result=>result.status===429)?'在线查询达到限额。已保留本机资料。':
          '在线查询失败。已保留本机资料，可重新搜索。';
      }
    }
    if(packResult?.kind&&!trouble&&!remote.length)trouble='离线数据包读取失败。可在「更多方式」重新安装。';
    loading=false;
    draw();
  }
  function update(){
    clearTimeout(timer);
    const version=++generation;
    picker.query=input.value;
    remote=[];pack=[];trouble='';visible=16;showOriginals=false;packPage=1;packMore=false;remotePage=1;remoteSources=[];
    loading=false;
    draw();
    if(picker.query.trim())timer=setTimeout(()=>void search(version),245);
  }
  picker.openItem=async id=>{
    let item=picker.external?.get(id);
    if(!item)return;
    if(id.startsWith('off-')){
      const version=generation;
      const found=await lookupFoodSource('off-detail',id.slice(4));
      if(!current(version))return;
      item=found.rows[0]?.food?found.rows[0]:item;
    }
    showOnlineFood(item);
  };
  input.addEventListener('compositionstart',()=>{typing=true;clearTimeout(timer);generation++;});
  input.addEventListener('compositionend',()=>{typing=false;update();});
  input.addEventListener('input',event=>{if(!typing&&!event.isComposing)update();});
  $('#food-find-form').onsubmit=event=>{
    event.preventDefault();
    if(typing)return;
    clearTimeout(timer);
    if(!loading)void search(generation);
  };
  original.onclick=()=>{showOriginals=!showOriginals;draw();};
  more.onclick=()=>{
    visible+=16;
    draw();
    if(box.childElementCount<visible&&(packMore||remoteSources.length))void search(generation,true);
  };
  $('#food-recipe').onclick=()=>showRecipeBuilder(available,currentFoodPickerState());
  const key=$('#food-key-settings'),packageButton=$('#food-pack-settings');
  key.hidden=!native||typeof Android.saveFoodKey!=='function'||typeof Android.hasFoodKey!=='function';
  key.onclick=()=>showFoodKeySettings(currentFoodPickerState());
  packageButton.hidden=!canInstallFoodPack();
  if(!packageButton.hidden)packageButton.textContent='管理离线食物库 · '+(hasOfflineFoodPack()?'已安装':'未安装');
  packageButton.onclick=()=>showFoodPackSettings(currentFoodPickerState());
  for(const [id,kind] of [['off','off'],['usda','usda'],['tfda','tfda'],['japan','mext']])
    $('#food-open-'+id).onclick=()=>openFoodDatabase(FoodOnline.links[kind]);
  update();
  loadOfflineFoods().then(({foods,unavailable})=>{
    if(foodPicker!==picker||!box.isConnected)return;
    available=foodLibraryCandidates(state.foodDiary,[...builtIn,...foods]);
    offlineIncomplete=unavailable;
    draw();
  });
}

function currentFoodPickerState() {
  return $('#food-find')&&foodPicker?{query:foodPicker.query,correction:foodPicker.correction}:null;
}

function showOnlineFood(item) {
  if (item.food) {
    const food = FoodDiary.cleanFood(item.food);
    if (food) return showFoodPortion(food);
  }
  const origin = currentFoodPickerState();
  closeDialog();
  foodDialog('<h2>商品与食物资料</h2><p class="food-form-names">'+foodNames(item)+'</p>'+
    '<p class="sub">数据源缺少可换算的热量或明确的份量单位。核对原始资料后可手填。</p>'+
    '<div class="actions"><button class="btn secondary" id="food-view-original">查看原始资料</button>'+
    '<button class="btn ghost" id="food-manual-from-source">手填并记餐</button>'+
    '<button class="small-link" id="food-back-to-search">返回搜索</button></div>');
  $('#food-view-original').onclick = ()=>openFoodDatabase(FoodOnline.sourceUrl(item.id));
  $('#food-back-to-search').onclick = ()=>drawFoodPicker(selectedMeal,origin?.query,origin);
  $('#food-manual-from-source').onclick = ()=>showManualFood(item,origin);
}
