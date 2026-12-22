// Process-local only. Callers must authorize first and key by the complete data scope.
export class SummaryCache<T>{
  private readonly values=new Map<string,{value:T;expires:number;bytes:number}>();
  private readonly pending=new Map<string,Promise<T>>();
  private bytes=0;
  readonly stats={hits:0,misses:0,joined:0};
  constructor(private ttl:number,private maxEntries:number,private maxBytes:number,private clock=Date.now){}
  async read(key:string,load:()=>Promise<T>,refresh=false):Promise<T>{
    if(!this.ttl)return load();
    const hit=this.values.get(key);
    if(hit){
      this.values.delete(key);
      if(!refresh && hit.expires>this.clock()){
        this.stats.hits++;
        this.values.set(key,hit);
        return hit.value;
      }
      this.bytes-=hit.bytes;
    }
    const existing=this.pending.get(key);
    if(existing){this.stats.joined++;return existing;}
    this.stats.misses++;
    if(this.pending.size>=this.maxEntries)return load();
    const promise=Promise.resolve().then(load).then(value=>{
      const bytes=Buffer.byteLength(JSON.stringify(value))+Buffer.byteLength(key);
      if(bytes<=this.maxBytes){
        while(this.values.size && (this.values.size>=this.maxEntries || this.bytes+bytes>this.maxBytes)){
          const oldest=this.values.keys().next().value!;
          this.bytes-=this.values.get(oldest)!.bytes;
          this.values.delete(oldest);
        }
        this.values.set(key,{value,expires:this.clock()+this.ttl,bytes});
        this.bytes+=bytes;
      }
      return value;
    }).finally(()=>this.pending.delete(key));
    this.pending.set(key,promise);
    return promise;
  }
}
