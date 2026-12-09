const fs=require('node:fs'),path=require('node:path');
function prepareFree(root,dist){
const html=path.join(dist,'index.html');fs.writeFileSync(html,fs.readFileSync(html,'utf8').replace('<script src="js/license-key.js"></script>','').replace('Licencia CJ · Consultar','Web gratuito · Información').replace('>Licencia CJ<','>Web gratuito<'));
fs.rmSync(path.join(dist,'js/license-key.js'),{force:true});
fs.copyFileSync(path.join(root,'scripts/license-web-free.js'),path.join(dist,'js/license.js'));
const help=path.join(dist,'js/help.js');fs.writeFileSync(help,fs.readFileSync(help,'utf8').replace('Consulta Licencia / Activación. Los métodos dependen del canal de distribución. La licencia del reproductor es independiente de IPTV.','El reproductor Web es gratuito, sin licencia ni período de prueba. El contenido IPTV depende de tu proveedor.').replace('Open License / Activation. Methods depend on distribution channel. The player license is separate from IPTV.','Web Player is free, with no license or trial. IPTV content depends on your provider.').replace('Consulte Licença / Ativação. Os métodos dependem do canal de distribuição. A licença do player é independente da IPTV.','O Web Player é gratuito, sem licença ou período de teste. O conteúdo IPTV depende do fornecedor.'));
const sw=path.join(dist,'sw.js');fs.writeFileSync(sw,fs.readFileSync(sw,'utf8').replace(",'./js/license-key.js'",'').replace('rc44-native-offline','rc44-web-free'));
}
module.exports={prepareFree};
