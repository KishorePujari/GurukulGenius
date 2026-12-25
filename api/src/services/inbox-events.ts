import {listen} from '../repositories/notification-events.js';

export class InboxSignals {
  private profiles=new Map<string,Set<()=>void>>();

  subscribe(institution:string,profile:string,refresh:()=>void) {
    const key=institution+':'+profile;
    const listeners=this.profiles.get(key)??new Set();
    this.profiles.set(key,listeners);
    listeners.add(refresh);
    return ()=>{
      listeners.delete(refresh);
      if (!listeners.size) this.profiles.delete(key);
    };
  }

  changed(key:string) {
    this.profiles.get(key)?.forEach(refresh=>refresh());
  }

  reconnect() {
    this.profiles.forEach(listeners=>listeners.forEach(refresh=>refresh()));
  }
}

export const inboxSignals=new InboxSignals();
let unsubscribe:(()=>void)|undefined;
export function startInboxSignals() {
  unsubscribe??=listen('gg_inbox',key=>inboxSignals.changed(key),()=>inboxSignals.reconnect());
}
export function stopInboxSignals() {
  unsubscribe?.();
  unsubscribe=undefined;
}
