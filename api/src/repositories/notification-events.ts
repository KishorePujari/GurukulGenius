import {Client} from 'pg';
import {env} from '../config.js';

// LISTEN needs a session, not a transaction-pooled connection. One per process.
export function listen(channel:'gg_inbox'|'gg_delivery'|'gg_transport', receive:(key:string)=>void, ready:()=>void) {
  let stopped=false;
  let connection:InstanceType<typeof Client>|undefined;
  let timer:NodeJS.Timeout|undefined;
  let delay=1000;
  async function connect() {
    const client=new Client({connectionString:process.env.DATABASE_LISTEN_URL||env.DATABASE_URL,keepAlive:true,connectionTimeoutMillis:10000});
    connection=client;
    function reconnect() {
      if (stopped || connection!==client) return;
      connection=undefined;
      console.warn('notification_listener_disconnected',{channel});
      void client.end().catch(()=>undefined);
      timer=setTimeout(connect,delay);
      delay=Math.min(30000,delay*2);
    }
    client.on('error',reconnect);
    client.on('end',reconnect);
    client.on('notification',(event:{channel:string;payload?:string})=>{
      if (event.channel===channel && connection===client) receive(event.payload||'');
    });
    try {
      await client.connect();
      await client.query('LISTEN '+channel);
      if (connection!==client || stopped) return;
      delay=1000;
      ready();
    } catch {reconnect();}
  }
  void connect();
  return ()=>{
    stopped=true;
    clearTimeout(timer);
    void connection?.end().catch(()=>undefined);
  };
}
