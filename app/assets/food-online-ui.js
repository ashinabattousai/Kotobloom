'use strict';

const foodOnlineRequests=requestQueue(22000);
const foodScopes = {local:'本地食物',off:'包装食品',usda:'基础食材'};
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

function requestFoodOnline(kind,query,page,finish) {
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
  const url = FoodOnline.requestUrl(kind,query,page,{demoKey:!android||typeof Android.saveFoodKey!=='function'});
  const token = newFoodId('food-search');
  const failure = {token,status:0,kind:'timeout'};
  const sent = foodOnlineRequests.send(token,finish,failure,()=>{
    if (android) Android.searchFood(token,url);
    else fetch(url,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout?.(22000)})
      .then(async response=>response.ok?{token,data:await response.json()}:{token,status:response.status})
      .catch(error=>({...failure,kind:error?.name==='TimeoutError'?'timeout':'network'})).then(receiveFoodOnline);
  });
  if(!sent)finish(failure);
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
  dialog('<h2>USDA API 密钥</h2><p class="sub">'+(configured?'已在此设备配置私人密钥。':'当前使用有请求限额的公开试用额度。')+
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

function mountFoodPicker(query='', initial=null) {
  const recentById = new Map();
  for (const entry of [...state.foodDiary.entries].reverse()) {
    if (!recentById.has(entry.food.id)) recentById.set(entry.food.id,entry.food);
  }
  const recent = [...recentById.values()];
  const withCatalog=foods=>[...new Map([...recent,...CHINA_FOOD_CATALOG,...PANTRY_FOODS,...FOOD_CATALOG,...foods,...state.foodDiary.foods].map(food=>[food.id,food])).values()];
  let available = withCatalog([]);
  const local = new Map(available.map(food=>[food.id,food]));
  const picker = {scope:'local',resultsByScope:new Map(),...initial,local,
    localType:initial?.localType||'all',group:initial?.group||'',localPage:initial?.localPage||1,request:0,loading:false,error:'',query};
  foodPicker = picker;
  dialog('<h2>记食物</h2><div class="food-picker-layout"><div class="food-picker-search"><div class="food-scopes" data-glass-toolbar role="group" aria-label="食物库">'+
    Object.entries(foodScopes).map(([key,label])=>'<button type="button" class="btn secondary" data-food-scope="'+key+'" aria-pressed="false">'+label+'</button>').join('')+
    '</div><form id="food-find-form"><label for="food-find">搜菜名或食材</label><div class="food-find-row">'+
    '<input type="search" id="food-find" maxlength="100" autocomplete="off" enterkeyhint="search" aria-describedby="food-query-source">'+
    '<button type="submit" class="btn" id="food-query-submit" hidden>搜索</button></div></form>'+
    '<div class="food-local-filters" role="group" aria-label="食物分类">'+
    [['all','全部'],['dishes','家常菜'],['ingredients','食材原料']].map(([id,name])=>'<button type="button" class="small-link" data-food-type="'+id+'">'+name+'</button>').join('')+
    '</div><div id="food-pantry-filter" hidden><label for="food-pantry-group">原料分类</label><select id="food-pantry-group"><option value="">全部原料</option>'+
    Object.keys(pantryGroups).map(group=>'<option>'+esc(group)+'</option>').join('')+'</select></div><p class="sub" id="food-query-source"></p></div><div class="food-picker-list"><p id="food-result-count" class="sub" role="status"></p>'+
    '<div id="food-results" class="food-search-results"></div><div id="food-page-controls" class="food-search-page"></div></div>'+
    '<div class="food-find-actions"><button class="btn secondary" data-action="food-manual">'+icon('plus',18)+' 手填食物或包装标签</button>'+
    '<button type="button" class="btn secondary" id="food-recipe">按配方估算</button>'+
    '<div class="food-source-links"><button class="small-link" id="food-open-database" hidden>打开数据源</button>'+
    '<button class="small-link" id="food-key-settings" hidden>设置 USDA 密钥</button>'+
    '<button class="small-link" id="food-open-tfda">台湾食品营养资料</button>'+
    '<button class="small-link" id="food-open-japan">日本食品成分库</button></div></div></div>');
  const input = $('#food-find'), box = $('#food-results'), status = $('#food-result-count'), submit = $('#food-query-submit');
  const source = $('#food-query-source'), controls = $('#food-page-controls'), official = $('#food-open-database');
  const isCurrent = version=>foodPicker===picker && box.isConnected && $('#modal').open && version===picker.request;
  const offAvailable = native && typeof Android.searchFood === 'function';
  const foodKeyAvailable=offAvailable&&typeof Android.saveFoodKey==='function'&&typeof Android.hasFoodKey==='function';
  input.value = query;

  let lastSearch;
  function drawLocalResults() {
    const q = picker.query.trim();
    const {localType,group}=picker;
    if (!lastSearch || lastSearch.catalog!==available || lastSearch.q!==q ||
        lastSearch.type!==localType || lastSearch.group!==group) {
      const filtered=localType==='dishes'?available.filter(food=>food.source==='recipe')
        :localType==='ingredients'?available.filter(food=>food.group && (!group || food.group===group)):available;
      lastSearch={catalog:available,q,type:localType,group,matches:q?FoodDiary.search(filtered,q):filtered};
    }
    const matches=lastSearch.matches;
    const pages = Math.max(1, Math.ceil(matches.length/20));
    picker.localPage = Math.min(picker.localPage,pages);
    const start = (picker.localPage-1)*20;
    const shown = matches.slice(start,start+20);
    status.textContent = (q?'匹配结果':picker.localType==='ingredients'?(picker.group||'全部原料'):picker.localType==='dishes'?'家常菜':recent.length?'最近吃过与常见食物':'常见食物')+
      ' · '+matches.length+' 项'+(pages>1?' · 第 '+picker.localPage+' / '+pages+' 页':'');
    if (pages>1) {
      for (const [step,label] of [[-1,'上一页'],[1,'下一页']]) {
        const button=document.createElement('button');
        button.type='button';
        button.className='small-link';
        button.textContent=label;
        button.disabled=picker.localPage+step<1 || picker.localPage+step>pages;
        button.onclick=()=>{picker.localPage+=step;draw();box.scrollTop=0;};
        controls.append(button);
      }
    }
    box.innerHTML = (shown.length?shown.map(food=>{
        const sourceLabel=food.recipe?'参考配方 · ':food.group?'中国 · '+esc(food.group)+' · ':'';
        const row=foodSearchRow(food,'food-select',sourceLabel+foodReference(food),foodEnergyLabel(food.kcal));
        return food.recipe?'<div class="food-recipe-result">'+row+
          '<button type="button" class="small-link" data-action="food-adjust-recipe" data-value="'+esc(food.id)+'">调整配方</button></div>':row;
      }).join('')
      : '<p class="sub">本机没有搜到。可以在线查找，或手填包装营养表。</p>')+
      (q?'<div class="food-find-actions"><button type="button" class="btn secondary" id="food-more-off">在线查更多包装食品</button>'+
        '<button type="button" class="btn secondary" id="food-more-usda">在线查更多基础食材</button></div>':'');
    if (q) {
      $('#food-more-off').onclick = ()=>{picker.scope='off';resetRequest();draw();searchPage(1);};
      $('#food-more-usda').onclick = ()=>{picker.scope='usda';resetRequest();draw();searchPage(1);};
    }
  }

  function draw() {
    const scope = picker.scope, isLocal = scope==='local';
    const result = picker.resultsByScope.get(scope);
    for (const button of document.querySelectorAll('[data-food-scope]')) {
      const active = button.dataset.foodScope===scope;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('secondary',!active);
    }
    input.placeholder = isLocal?'土豆、胡萝卜、柚子、土豆丝':scope==='off'?'商品名、品牌或条码':'鸡蛋 / boiled egg / ゆで卵';
    submit.hidden = isLocal;
    submit.disabled = !picker.query.trim() || picker.loading || (scope==='off'&&!offAvailable);
    official.hidden = isLocal;
    $('#food-key-settings').hidden=scope!=='usda'||!foodKeyAvailable;
    controls.innerHTML = '';
    source.textContent = isLocal?(picker.offlineIncomplete?'部分离线资料暂不可用':''):scope==='off'?'Open Food Facts · 支持粘贴包装上的数字条码'
      :'USDA FoodData Central · '+(foodKeyAvailable&&Android.hasFoodKey()?'私人密钥':'公开试用额度')+' · 支持英文与已收录的中日文别名';
    $('.food-local-filters').hidden=!isLocal;
    for(const button of document.querySelectorAll('[data-food-type]'))
      button.setAttribute('aria-pressed',String(button.dataset.foodType===picker.localType));
    $('#food-pantry-filter').hidden=!isLocal || picker.localType!=='ingredients';
    $('#food-pantry-group').value=picker.group;
    if (isLocal) return drawLocalResults();

    status.textContent = picker.loading?'正在查询…':picker.error || (result
      ? (result.pageCount>1?'第 '+result.page+' 页 · ':'')+result.matches.length+' 条结果'
        +(scope==='usda'&&result.sourceQuery!==picker.query.trim()?' · '+result.sourceQuery:'')
      : scope==='off'&&!offAvailable?'包装食品的在线检索可在 Android 应用内使用。':'');
    if (!result) {box.innerHTML='';return;}
    box.innerHTML = result.matches.length ? result.matches.map(item=>foodSearchRow(item,'food-online-item',
      item.food?foodReference(item.food):'查看资料',item.food?foodEnergyLabel(item.food.kcal):'')).join('')
      : '<p class="sub">这一页没有匹配。可换关键词、语言或数据源。</p>';
    if (!picker.loading && result.pageCount>1) {
      controls.innerHTML = '<button type="button" class="small-link" id="food-prev-page" '+(result.page<=1?'disabled':'')+'>上一页</button>'+
        '<button type="button" class="small-link" id="food-next-page" '+(result.page>=result.pageCount?'disabled':'')+'>下一页</button>';
      $('#food-prev-page').onclick = ()=>searchPage(result.page-1);
      $('#food-next-page').onclick = ()=>searchPage(result.page+1);
    }
  }

  function resetRequest() {
    ++picker.request;
    picker.error = '';
    picker.loading = false;
  }

  function searchPage(page) {
    const original = picker.query.trim();
    if (!original || picker.loading) return;
    const scope = picker.scope;
    if (scope==='local' || (scope==='off' && !offAvailable)) return;
    const code = scope==='off'?FoodOnline.barcodeQuery(original):'';
    if (code) return lookupOffProduct(code);
    const query = scope==='usda'?FoodOnline.usdaQuery(original,available):original;
    if (!query) {
      picker.error = '这项食物没有内置英文别名。请试试英文，或打开日本食品成分库。';
      draw();
      return;
    }
    const version = ++picker.request;
    picker.loading = true;
    picker.error = '';
    draw();
    requestFoodOnline(scope,query,page,response=>{
      if (!isCurrent(version)) return;
      picker.loading = false;
      if (!response.data) {picker.error=foodOnlineError(response);draw();return;}
      try {
        const found = FoodOnline.results(scope,response.data);
        picker.resultsByScope.set(scope,{...found,page,sourceQuery:query});
      } catch {
        picker.error = '数据源返回暂不可读的结果，请重试。';
      }
      draw();
    });
  }

  function lookupOffProduct(code,item=null) {
    if (picker.loading) return;
    const version = ++picker.request;
    picker.loading = true;
    picker.error = '';
    draw();
    requestFoodOnline('off-detail',code,1,response=>{
      if (!isCurrent(version)) return;
      picker.loading = false;
      const detail = FoodOnline.offProduct(response.data?.product,code);
      if (detail) {
        const names = {zh:detail.zh||item?.zh||'',ja:detail.ja||item?.ja||'',en:detail.en||item?.en||''};
        const result = {...detail,...names,brand:item?.brand,food:detail.food?{...detail.food,...names}:null};
        if (!item) picker.resultsByScope.set('off',{matches:[result],page:1,pageCount:1});
        return showOnlineFood(result);
      }
      if (response.status===404 || response.data?.status===0) {
        if (item) return showOnlineFood(item);
        picker.error = '这个条码没有查到商品。可试试商品名，或手填包装营养表。';
      } else {
        picker.error = response.data?'数据源返回暂不可读的结果，请重试。':foodOnlineError(response);
      }
      draw();
    });
  }

  picker.openItem = id=>{
    if (picker.loading) return;
    const item = picker.resultsByScope.get(picker.scope)?.matches.find(result=>result.id===id);
    if (!item) return;
    if (item.id.startsWith('off-') && !item.food) return lookupOffProduct(item.id.slice(4),item);
    showOnlineFood(item);
  };

  $('#food-find-form').onsubmit = event=>{event.preventDefault();searchPage(1);};
  function updateQuery() {
    if (picker.query.trim()!==input.value.trim()) {
      picker.localPage=1;
      picker.resultsByScope.clear();
      resetRequest();
    }
    picker.query = input.value;
    draw();
  }
  input.addEventListener('input',event=>{
    if (!event.isComposing) updateQuery();
  });
  input.addEventListener('compositionend',updateQuery);
  for (const button of document.querySelectorAll('[data-food-scope]')) {
    button.onclick = ()=>{
      if (picker.scope===button.dataset.foodScope) return;
      picker.scope = button.dataset.foodScope;
      resetRequest();
      draw();
    };
  }
  for(const button of document.querySelectorAll('[data-food-type]'))button.onclick=()=>{picker.localType=button.dataset.foodType;picker.localPage=1;draw();};
  $('#food-pantry-group').onchange=event=>{picker.group=event.target.value;picker.localPage=1;draw();};
  official.onclick = ()=>{
    if (picker.scope==='local') return;
    const query = picker.query.trim();
    if (picker.scope==='off' && query) {
      const code = FoodOnline.barcodeQuery(query);
      if (code) return openFoodDatabase(FoodOnline.sourceUrl('off-'+code));
      const params = new URLSearchParams({action:'process',search_terms:query});
      openFoodDatabase(FoodOnline.links.off+'cgi/search.pl?'+params);
    } else {
      openFoodDatabase(FoodOnline.links[picker.scope]);
    }
  };
  $('#food-recipe').onclick=()=>showRecipeBuilder(available,currentFoodPickerState());
  $('#food-key-settings').onclick=()=>showFoodKeySettings(currentFoodPickerState());
  $('#food-open-japan').onclick = ()=>openFoodDatabase(FoodOnline.links.mext);
  $('#food-open-tfda').onclick = ()=>openFoodDatabase(FoodOnline.links.tfda);
  draw();
  loadOfflineFoods().then(({foods,unavailable})=>{
    if (foodPicker!==picker||!box.isConnected) return;
    available=withCatalog(foods);
    picker.local=new Map(available.map(food=>[food.id,food]));
    picker.offlineIncomplete=unavailable;
    draw();
  });
  if (query && !initial) input.focus();
}

function currentFoodPickerState() {
  if (!$('#food-find') || !foodPicker) return null;
  const {scope,resultsByScope,query,localType,group,localPage} = foodPicker;
  return {scope,resultsByScope,query,localType,group,localPage};
}

function showOnlineFood(item) {
  if (item.food) {
    const food = FoodDiary.cleanFood(item.food);
    if (food) return showFoodPortion(food);
  }
  const origin = currentFoodPickerState();
  closeDialog();
  dialog('<h2>商品与食物资料</h2><p class="food-form-names">'+foodNames(item)+'</p>'+
    '<p class="sub">数据源缺少可换算的热量或明确的份量单位。核对原始资料后可手填。</p>'+
    '<div class="actions"><button class="btn secondary" id="food-view-original">查看原始资料</button>'+
    '<button class="btn ghost" id="food-manual-from-source">手填并记餐</button>'+
    '<button class="small-link" id="food-back-to-search">返回搜索</button></div>');
  $('#food-view-original').onclick = ()=>openFoodDatabase(FoodOnline.sourceUrl(item.id));
  $('#food-back-to-search').onclick = ()=>drawFoodPicker(selectedMeal,origin?.query,origin);
  $('#food-manual-from-source').onclick = ()=>showManualFood(item,origin);
}
