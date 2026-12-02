(function (root) {
  'use strict';

  const links = {
    off:'https://world.openfoodfacts.org/',
    usda:'https://fdc.nal.usda.gov/food-search/',
    mext:'https://fooddb.mext.go.jp/',
    tfda:'https://data.gov.tw/dataset/8543'
  };
  const barcode = /^\d{4,24}$/;
  const fdcId = /^\d{1,12}$/;
  const offFields = ['code','lang','product_name','product_name_zh','product_name_ja','product_name_en','brands'];
  const offNutrition = ['nutriments','nutrition_data_per','serving_size','serving_quantity_unit','product_quantity_unit','quantity'];

  function barcodeQuery(query) {
    const digits = query.normalize('NFKC').replace(/[\s-]+/g,'');
    return /^(?:\d{8}|\d{12,14})$/.test(digits) ? digits : '';
  }

  function requestUrl(kind, query, page=1, {demoKey=true}={}) {
    if (kind === 'off-detail' && barcode.test(query))
      return links.off+'api/v2/product/'+query+'.json?'+new URLSearchParams({fields:[...offFields,...offNutrition].join(',')});
    if (kind === 'off')
      return 'https://search.openfoodfacts.org/search?'+new URLSearchParams({q:query, page, page_size:12, fields:[...offFields,...offNutrition].join(',')});
    if (kind === 'usda')
      return 'https://api.nal.usda.gov/fdc/v1/foods/search?'+new URLSearchParams({
        query,pageNumber:page,pageSize:8,...(demoKey?{api_key:'DEMO_KEY'}:{})
      });
    throw new Error('Unknown food source.');
  }

  function sourceUrl(id) {
    if (/^off-\d{4,24}$/.test(id)) return links.off+'product/'+id.slice(4);
    if (/^usda-\d{1,12}$/.test(id)) return 'https://fdc.nal.usda.gov/food-details/'+id.slice(5)+'/nutrients';
    if (/^tfda-[a-z0-9]{1,20}$/.test(id)) return links.tfda;
    return '';
  }

  function value(input, max) {
    return typeof input === 'number' && Number.isFinite(input) && input>=0 && input<=max ? input : null;
  }

  function offEnergy(nutrients, suffix) {
    const kcal = value(nutrients['energy-kcal'+suffix],9000);
    if (kcal != null) return kcal;
    const kj = value(nutrients['energy-kj'+suffix],37656) ?? value(nutrients['energy'+suffix],37656);
    return kj == null ? null : kj / 4.184;
  }

  function safeText(input) {
    return typeof input === 'string' ? input.trim().slice(0,100) : '';
  }

  function offNames(product) {
    const fallback = safeText(product.product_name);
    const declared = String(product.lang || '').toLowerCase().split('-')[0];
    const lang = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(fallback) ? 'ja'
      : ['zh','ja'].includes(declared) ? declared
      : /\p{Script=Han}/u.test(fallback) ? 'zh' : 'en';
    const names = {zh:safeText(product.product_name_zh),ja:safeText(product.product_name_ja),en:safeText(product.product_name_en)};
    if (!names[lang]) names[lang] = fallback;
    return names;
  }

  function unitType(input) {
    const unit = String(input??'').toLowerCase();
    if (/(?:^|\d|\s)(?:ml|cl|dl|l|fl\s*oz|millilit(?:er|re)s?)\b/.test(unit)) return '100ml';
    if (/(?:^|\d|\s)(?:g|kg|mg|oz|lb|grams?)\b/.test(unit)) return '100g';
    return '';
  }

  function offProduct(product, requestedCode) {
    const code = String(product?.code ?? '');
    if (!barcode.test(code) || !barcode.test(requestedCode) || code.padStart(24,'0') !== requestedCode.padStart(24,'0')) return null;
    const names = offNames(product), id = 'off-'+code;
    const serving = safeText(product.serving_size);
    const nutrients = product.nutriments || {};
    const byServing = product.nutrition_data_per === 'serving' && Boolean(serving);
    const packageBasis = unitType(product.product_quantity_unit) || unitType(product.quantity);
    const servingBasis = unitType(product.serving_quantity_unit) || unitType(serving);
    const basis = byServing ? 'serving' : packageBasis && servingBasis && packageBasis !== servingBasis ? '' : packageBasis || servingBasis;
    const suffix = byServing ? '_serving' : '_100g';
    const kcal = offEnergy(nutrients,suffix);
    const food = {id,...names,source:'off',basis,unit:byServing?'份':basis==='100ml'?'mL':'g',kcal,
      protein:value(nutrients['proteins'+suffix],1000),
      fat:value(nutrients['fat'+suffix],1000),carbs:value(nutrients['carbohydrates'+suffix],1000),
      fiber:value(nutrients['fiber'+suffix],1000),sugars:value(nutrients['sugars'+suffix],1000),
      sodiumMg:value(nutrients['sodium'+suffix],1000),saltG:value(nutrients['salt'+suffix],1000)};
    if (food.sodiumMg != null) food.sodiumMg *= 1000;
    if (byServing) food.serving = serving;
    const hasNutrition = ['kcal','protein','fat','carbs','fiber','sugars','sodiumMg','saltG'].some(key=>food[key]!=null);
    return {id,...names,food:basis && hasNutrition ? food : null};
  }

  function usdaFood(item) {
    if (!fdcId.test(String(item?.fdcId))||!['Foundation','SR Legacy','Survey (FNDDS)','Branded'].includes(item.dataType)) return null;
    const en = safeText(item.description);
    if (!en) return null;
    const id = 'usda-'+item.fdcId;
    const brand=safeText(item.brandName||item.brandOwner);
    const datasetType=item.dataType;
    const servings=item.labelNutrients;
    if(datasetType==='Branded'&&servings&&Number.isFinite(item.servingSize)&&item.servingSize>0){
      const measure=safeText(item.servingSizeUnit);
      const label=(name,limit)=>value(servings[name]?.value,limit);
      const food={id,en,brand,datasetType,source:'usda',basis:'serving',unit:'份',serving:safeText(item.householdServingFullText)||item.servingSize+' '+measure,
        kcal:label('calories',9000),protein:label('protein',1000),fat:label('fat',1000),carbs:label('carbohydrates',1000),
        fiber:label('fiber',1000),sugars:label('sugars',1000),sodiumMg:label('sodium',1000000)};
      return {id,en,brand,food:root.FoodDiary.nutrients.some(key=>food[key]!=null)?food:null};
    }
    const nutrients = Array.isArray(item.foodNutrients) ? item.foodNutrients : [];
    const lookup = (number,unit,max) => value(nutrients.find(n=>n?.nutrientId===number && n.unitName?.toUpperCase()===unit)?.value,max);
    const kj=lookup(1062,'KJ',37656);
    const kcal = lookup(1008,'KCAL',9000) ?? lookup(2047,'KCAL',9000) ?? lookup(2048,'KCAL',9000)
      ?? (kj==null?null:kj/4.184);
    const food={id,en,basis:'100g',unit:'g',source:'usda',datasetType,brand,kcal,protein:lookup(1003,'G',1000),
      fat:lookup(1004,'G',1000),carbs:lookup(1005,'G',1000),fiber:lookup(1079,'G',1000),
      sugars:lookup(2000,'G',1000)??lookup(1063,'G',1000),sodiumMg:lookup(1093,'MG',1000000)};
    return {id,en,brand,food:root.FoodDiary.nutrients.some(key=>food[key]!=null)?food:null};
  }

  function results(kind, payload) {
    const items = kind==='off'?payload.hits:payload.foods;
    if (!Array.isArray(items)) throw new Error('Invalid response');
    if (payload.timed_out) throw new Error('Search timed out');
    const matches = items.flatMap(item=>{
      if (kind==='usda') {
        const result = usdaFood(item);
        return result?[result]:[];
      }
      const code = String(item?.code??'');
      if (!barcode.test(code)) return [];
      const names = offNames(item);
      const detail = offProduct(item,code);
      return [{id:'off-'+code,...names,food:detail?.food||null,
        brand:safeText(Array.isArray(item.brands)?item.brands.join(' / '):item.brands)}];
    });
    const pages = Number(kind==='off'?payload.page_count:payload.totalPages);
    const unique = [...new Map(matches.map(item=>[item.id,item])).values()];
    if (kind==='off') unique.sort((a,b)=>Number(!!b.food)-Number(!!a.food));
    return {matches:unique,
      pageCount:Number.isSafeInteger(pages)&&pages>0 ? pages : 1};
  }

  function usdaQuery(query, localCatalog) {
    if (!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(query)) return query;
    const term = root.FoodDiary.normalize(query);
    const searchable=localCatalog.filter(food=>food.en);
    const exact=searchable.find(food=>[food.zh,food.zhHant,food.ja,...(food.aliases||[])].filter(Boolean).some(name=>root.FoodDiary.normalize(name)===term));
    return exact?.en||'';
  }

  const api = {links,requestUrl,sourceUrl,barcodeQuery,offProduct,results,usdaQuery};
  root.FoodOnline = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
