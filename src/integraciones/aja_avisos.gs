// Archivo separado: no reemplaza Código.gs ni las funciones de sincronización.
function ajaAvisosApi_(body) {
  const props=PropertiesService.getScriptProperties();
  const base=props.getProperty('AJA_SYNC_URL')||'';
  const secret=props.getProperty('AJA_SYNC_SECRET')||'';
  if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/aja-sheets$/.test(base)||secret.length<32)throw Error('Falta AJA_SYNC_URL o AJA_SYNC_SECRET. Usa las propiedades de Sheets ya configuradas.');
  const url=base.replace(/aja-sheets$/,'aja-seguimiento');
  const r=UrlFetchApp.fetch(url,{method:'post',contentType:'application/json',headers:{'x-aja-sync-secret':secret},payload:JSON.stringify(body),muteHttpExceptions:true,followRedirects:false});
  if(r.getResponseCode()!==200)throw Error('Avisos: HTTP '+r.getResponseCode());
  return JSON.parse(r.getContentText());
}
function ajaEnviarAvisos() {
  const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
  try {
    const correo=(PropertiesService.getScriptProperties().getProperty('AJA_AVISOS_EMAIL')||'').trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))throw Error('Configura AJA_AVISOS_EMAIL con tu correo privado.');
    const avisos=ajaAvisosApi_({accion:'avisos_lote'}).avisos||[];
    if(!avisos.length||MailApp.getRemainingDailyQuota()<1)return;
    const lineas=avisos.map(a=>(a.tipo==='pedido'?'Pedido web registrado':'Solicitud por revisar')+' · '+a.referencia+' · '+Utilities.formatDate(new Date(a.creado_en),'America/Bogota','dd/MM/yyyy HH:mm'));
    const texto='Hola, taller de Ajá Studio.\n\n'+lineas.join('\n')+'\n\nAbre el taller: https://ajastudio.online/admin.html\nRevisa el estado del pago antes de fabricar. Este aviso no confirma ningún cobro.';
    MailApp.sendEmail({to:correo,subject:avisos.length===1?'Ajá Studio · Nuevo pedido o solicitud web':'Ajá Studio · '+avisos.length+' novedades web',body:texto,name:'Ajá Studio · Taller'});
    ajaAvisosApi_({accion:'avisos_confirmar',ids:avisos.map(a=>a.id)});
  } finally {lock.releaseLock();}
}
function ajaActivarAvisos() {
  const correo=(PropertiesService.getScriptProperties().getProperty('AJA_AVISOS_EMAIL')||'').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))throw Error('Primero agrega AJA_AVISOS_EMAIL en Propiedades de la secuencia de comandos.');
  // Comprobar la conexión antes de instalar el disparador.
  ajaAvisosApi_({accion:'avisos_lote'});
  MailApp.sendEmail({to:correo,subject:'Ajá Studio · Avisos activados',body:'Los avisos de nuevos pedidos y solicitudes estarán activos. La revisión se ejecuta aproximadamente cada cinco minutos.',name:'Ajá Studio · Taller'});
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='ajaEnviarAvisos'))ScriptApp.newTrigger('ajaEnviarAvisos').timeBased().everyMinutes(5).create();
  ajaEnviarAvisos();
}
