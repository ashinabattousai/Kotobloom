
(function(root) {
  'use strict';

  const partitionCount = 32;
  function partitionFor(key) {
    let hash = 2166136261;
    for (let index=0; index<key.length; index++) hash=Math.imul(hash^key.charCodeAt(index),16777619);
    return (hash>>>0)%partitionCount;
  }
  const partitions = new Map();
  const inFlight = new Map();

  function register(partition, entries) {
    partitions.set(partition,entries);
  }

  function load(partition) {
    if (partitions.has(partition)) return Promise.resolve(true);
    if (inFlight.has(partition)) return inFlight.get(partition);
    const script = document.createElement('script');
    script.async = true;
    script.src='word-knowledge-parts/part-'+partition+'.js';
    const result = new Promise(resolve=>{
      const finish=()=>{
        script.onload=script.onerror=null;
        script.remove();
        inFlight.delete(partition);
        resolve(partitions.has(partition));
      };
      script.onload=script.onerror=finish;
    });
    inFlight.set(partition,result);
    document.head.append(script);
    return result;
  }

  const store = {
    partitionCount,partitionFor,register,load,
    ready:key=>partitions.has(partitionFor(key)),
    get(key) {
      const entries=partitions.get(partitionFor(key));
      return entries&&Object.hasOwn(entries,key)?entries[key]:undefined;
    }
  };
  root.WordKnowledgeStore=store;
  if(typeof module!=='undefined')module.exports=store;
})(typeof window!=='undefined'?window:globalThis);
