/* b2b-chat.js — In-App Buyer-Seller Messaging for Bharat B2B Hub
   LocalStorage-based, zero backend, works offline.
   Each conversation is keyed by supplier id. */
(function(){
'use strict';
if (!window.LOCAL_CHAT) {
  const DB_KEY = 'b2b_chats';

  function load() {
    try { return JSON.parse(localStorage.getItem(DB_KEY)||'{}'); } catch(e){ return {}; }
  }
  function save(chats) { localStorage.setItem(DB_KEY, JSON.stringify(chats)); }

  window.LOCAL_CHAT = {
    getConversations() {
      const chats = load();
      return Object.entries(chats).map(([id, c]) => ({
        id, name: c.name, lastMsg: (c.messages||[]).slice(-1)[0]?.text||'',
        unread: (c.messages||[]).filter(m=>!m.read).length, updated: c.updated||''
      })).sort((a,b)=>b.updated.localeCompare(a.updated));
    },
    getMessages(supplierId) {
      const chats = load();
      const c = chats[supplierId];
      if (c) { c.messages.forEach(m=>m.read=true); save(chats); }
      return (c?.messages||[]).slice(-50);
    },
    sendMessage(supplierId, supplierName, text) {
      if (!text.trim()) return;
      const chats = load();
      if (!chats[supplierId]) chats[supplierId] = { name:supplierName, messages:[] };
      chats[supplierId].messages.push({
        id:'M'+Date.now().toString(36), text:text.trim(),
        from:'buyer', time:new Date().toISOString(), read:true
      });
      chats[supplierId].updated = new Date().toISOString();
      save(chats);
    },
    replySupplier(supplierId, supplierName, text) {
      if (!text.trim()) return;
      const chats = load();
      if (!chats[supplierId]) chats[supplierId] = { name:supplierName, messages:[] };
      // Simulate auto-reply
      const replyText = 'Thank you for your interest. We will review your query and get back to you shortly. - ' + (supplierName||'Supplier');
      chats[supplierId].messages.push(
        { id:'M'+Date.now().toString(36), text:text.trim(), from:'buyer', time:new Date().toISOString(), read:true },
        { id:'M'+(Date.now()+1).toString(36), text:replyText, from:'supplier', time:new Date().toISOString(), read:true }
      );
      chats[supplierId].updated = new Date().toISOString();
      save(chats);
    },
    clearAll() { localStorage.removeItem(DB_KEY); }
  };
}
})();
