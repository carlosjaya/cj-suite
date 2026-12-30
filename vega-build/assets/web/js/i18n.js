(function(g){
'use strict';
var CODES=['es','en','pt','zh','ru'];
var NAMES={es:'Español',en:'English',pt:'Português',zh:'中文',ru:'Русский'};
var BADGES={es:'ES',en:'EN',pt:'PT',zh:'中文',ru:'RU'};

function loadLang(){
  try{
    var v=String(localStorage.getItem('xtream_lang')||'es').toLowerCase().trim();
    if(CODES.indexOf(v)>=0)return v;
  }catch(e){}
  return 'es';
}
var curLang=loadLang();

var DICT={
  // [pt, zh, ru] keyed by English string (fallback by Spanish string)
  'Language':['Idioma','语言','Язык'],
  'Home':['Início','首页','Главная'],
  'Live TV':['TV ao vivo','直播电视','Прямой эфир'],
  '▶ Live TV':['▶ TV ao vivo','▶ 直播电视','▶ Прямой эфир'],
  'Movies':['Filmes','电影','Фильмы'],
  'Series':['Séries','剧集','Сериалы'],
  'Favorites':['Favoritos','收藏','Избранное'],
  '★ Favorites':['★ Favoritos','★ 收藏','★ Избранное'],
  '★ Favorite':['★ Favorito','★ 已收藏','★ В избранном'],
  '☆ Favorite':['☆ Favorito','☆ 收藏','☆ В избранное'],
  '★ Favorited':['★ Nos favoritos','★ 已收藏','★ В избранном'],
  'Radio':['Rádio','电台','Радио'],
  'Free Radio':['Rádio Grátis','免费电台','Бесплатное радио'],
  '📻 Free Radio':['📻 Rádio Grátis','📻 免费电台','📻 Бесплатное радио'],
  'TV Guide':['Guia de TV','电视指南','Телегид'],
  'Accounts':['Contas','账户','Аккаунты'],
  'Accounts / Profiles':['Contas / Perfis','账户 / 配置文件','Аккаунты / Профили'],
  '👤 Accounts & Profiles':['👤 Contas e Perfis','👤 账户与配置','👤 Аккаунты и профили'],
  '👤 Accounts / Profiles':['👤 Contas / Perfis','👤 账户 / 配置文件','👤 Аккаунты / Профили'],
  'Settings':['Configurações','设置','Настройки'],
  '⚙ Settings':['⚙ Configurações','⚙ 设置','⚙ Настройки'],
  'Refresh':['Atualizar','刷新','Обновить'],
  'Refresh all':['Atualizar tudo','全部刷新','Обновить всё'],
  'Refresh catalog':['Atualizar catálogo','刷新目录','Обновить каталог'],
  '🔄 Refresh catalog':['🔄 Atualizar catálogo','🔄 刷新目录','🔄 Обновить каталог'],
  'Parental controls':['Controle parental','家长控制','Родительский контроль'],
  '🔒 Parental controls':['🔒 Controle parental','🔒 家长控制','🔒 Родительский контроль'],
  'Done':['Concluir edição','完成','Готово'],
  'Folders':['Pastas','文件夹','Папки'],
  'All':['Todas','全部','Все'],
  'All folders':['Todas as pastas','所有文件夹','Все папки'],
  'All content':['Todo o catálogo','全部内容','Весь каталог'],
  'Recently added':['Adicionados recentemente','最近添加','Недавно добавленные'],
  'Back to series':['Voltar às séries','返回剧集','Назад к сериалам'],
  'Lock/unlock folder':['Bloquear/desbloquear pasta','锁定/解锁文件夹','Заблокировать/разблокировать папку'],
  'Change PIN':['Alterar PIN','更改 PIN 码','Изменить PIN'],
  'Previous':['Anterior','上一页','Назад'],
  'Next':['Próximo','下一页','Далее'],
  'Search content':['Buscar conteúdo','搜索内容','Поиск контента'],
  '🔍 Filter folder…':['🔍 Filtrar pasta…','🔍 筛选文件夹…','🔍 Фильтр папок…'],
  'Loading…':['Carregando…','加载中…','Загрузка…'],
  'Loading details…':['Carregando detalhes…','正在加载详情…','Загрузка сведений…'],
  'Loading series details…':['Carregando ficha da série…','正在加载剧集详情…','Загрузка сведений о сериале…'],
  'Information unavailable':['Informação indisponível','暂无信息','Информация недоступна'],
  'No additional synopsis from provider.':['Sem sinopse adicional do provedor.','提供商未提供更多简介。','Нет дополнительного описания от провайдера.'],
  '▶ Play':['▶ Reproduzir','▶ 播放','▶ Воспроизвести'],
  '▶ Resume from ':['▶ Continuar de ','▶ 从此处继续 ','▶ Продолжить с '],
  '↺ Start from beginning':['↺ Começar do início','↺ 从头播放','↺ Сначала'],
  '▶ Continue watching':['▶ Continuar assistindo','▶ 继续观看','▶ Продолжить просмотр'],
  'Movie':['Filme','电影','Фильм'],
  'Director: ':['Diretor: ','导演：','Режиссёр: '],
  'Cast: ':['Elenco: ','演员：','В ролях: '],
  'Country: ':['País: ','国家/地区：','Страна: '],
  'No episodes available.':['Sem episódios disponíveis.','暂无剧集。','Нет доступных серий.'],
  'channels':['canais','个频道','каналов'],
  'movies':['filmes','部电影','фильмов'],
  'series':['séries','部剧集','сериалов'],
  'series entries':['entradas de séries','条剧集','записей сериалов'],
  'folders':['pastas','个文件夹','папок'],
  'items':['itens','项','элементов'],
  'results':['resultados','条结果','результатов'],
  'Open folder':['Abrir pasta','打开文件夹','Открыть папку'],
  'OK toggles lock · ':['OK alterna bloqueio · ','OK 切换锁定 · ','OK переключает блок · '],
  'OK to play':['OK para reproduzir','按 OK 播放','OK для воспроизведения'],
  'OK to open':['OK para abrir','按 OK 打开','OK чтобы открыть'],
  'Protected content':['Conteúdo protegido','受保护内容','Защищённый контент'],
  'Toggle series lock':['Alternar bloqueio da série','切换剧集锁定','Блокировка сериала'],
  'Manage episodes':['Gerenciar episódios','管理剧集','Управление сериями'],
  'Enter parental PIN':['Digite o PIN parental','请输入家长 PIN 码','Введите родительский PIN'],
  'Incorrect PIN':['PIN incorreto','PIN 码不正确','Неверный PIN'],
  'New PIN (4–8 digits)':['Novo PIN (4–8 dígitos)','新 PIN 码（4–8 位数字）','Новый PIN (4–8 цифр)'],
  'Confirm PIN':['Confirmar PIN','确认 PIN 码','Подтвердите PIN'],
  'PINs differ':['Os PINs não coincidem','两次输入的 PIN 不一致','PIN-коды не совпадают'],
  'Choose a section':['Escolha uma seção','请选择分区','Выберите раздел'],
  'IPTV playlist':['Lista IPTV','IPTV 列表','Плейлист IPTV'],
  'Choose IPTV profile':['Escolher perfil IPTV','选择 IPTV 配置文件','Выбрать профиль IPTV'],
  'No profiles in this session.':['Não há perfis nesta sessão.','当前会话没有配置文件。','В этой сессии нет профилей.'],
  'No saved profiles.':['Não há perfis salvos.','没有已保存的配置文件。','Нет сохранённых профилей.'],
  '＋ Add account':['＋ Adicionar conta','＋ 添加账户','＋ Добавить аккаунт'],
  'Sign out (keep profile)':['Sair (manter perfil)','退出登录（保留配置）','Выйти (сохранить профиль)'],
  'Sign out? Profiles will be kept for this session.':['Sair? Os perfis serão mantidos nesta sessão.','确定退出？配置文件将保留在当前会话中。','Выйти? Профили сохранятся в этой сессии.'],
  'Sign out? Saved profiles will be kept.':['Sair? Os perfis salvos serão mantidos.','确定退出？已保存的配置文件将保留。','Выйти? Сохранённые профили останутся.'],
  'Profiles are kept while the app is open.':['Os perfis ficam salvos enquanto o app estiver aberto.','应用打开期间将保留配置文件。','Профили сохраняются, пока приложение открыто.'],
  'Profiles are saved locally when secure storage is available.':['Os perfis são salvos localmente quando há armazenamento seguro.','在支持安全存储的设备上将本地保存配置。','Профили сохраняются локально при наличии защищённого хранилища.'],
  'Continue with this account':['Continuar com esta conta','继续使用此账户','Продолжить с этим аккаунтом'],
  'Connect to this account':['Conectar a esta conta','连接到此账户','Подключиться к этому аккаунту'],
  'Edit profile':['Editar perfil','编辑配置','Редактировать профиль'],
  'Delete profile':['Excluir perfil','删除配置','Удалить профиль'],
  'Delete local profile? This does not cancel your IPTV subscription.':['Excluir este perfil local? Isso não cancela sua assinatura IPTV.','删除本地配置？这不会取消您的 IPTV 订阅。','Удалить локальный профиль? Это не отменит подписку IPTV.'],
  'Back':['Voltar','返回','Назад'],
  'Edit the details and press Connect to save.':['Edite os dados e pressione Conectar para salvar.','编辑信息后点击“连接”保存。','Измените данные и нажмите «Подключить» для сохранения.'],
  'Your entertainment hub':['Seu centro de entretenimento','您的娱乐中心','Ваш центр развлечений'],
  'Live channels & categories':['Canais e categorias ao vivo','直播频道与分类','Каналы и категории в прямом эфире'],
  'On-demand cinema with audio & subs':['Cinema sob demanda com áudio e legendas','点播影院，支持多音轨和字幕','Кино по запросу со звуком и субтитрами'],
  'Full seasons & episodes':['Temporadas e episódios completos','完整季与剧集','Полные сезоны и серии'],
  'Worldwide stations · 0 IPTV usage':['Emissoras do mundo · 0 uso de IPTV','全球电台 · 不占用 IPTV','Мировые станции · 0 трафика IPTV'],
  '📱 Mobile remote':['📱 Controle pelo celular','📱 手机遥控器','📱 Пульт с телефона'],
  'IPTV subscription':['Assinatura IPTV','IPTV 订阅','Подписка IPTV'],
  'Free web player':['Reprodutor web gratuito','免费网页播放器','Бесплатный веб-плеер'],
  'License / Activation':['Licença / Ativação','许可证 / 激活','Лицензия / Активация'],
  'Network diagnostics':['Rede e diagnóstico','网络与诊断','Сеть и диагностика'],
  'WhatsApp':['WhatsApp','WhatsApp','WhatsApp'],
  'Help':['Ajuda','帮助','Помощь'],
  '🌐 Language':['🌐 Idioma','🌐 语言','🌐 Язык'],
  '🖥 Picture / screen':['🖥 Imagem / tela','🖥 画面 / 屏幕','🖥 Изображение / экран'],
  '⬇ Check update':['⬇ Verificar atualização','⬇ 检查更新','⬇ Проверить обновления'],
  '⚙ Advanced options ›':['⚙ Opções avançadas ›','⚙ 高级选项 ›','⚙ Дополнительно ›'],
  'Advanced options':['Opções avançadas','高级选项','Дополнительные настройки'],
  'Appearance':['Aparência','外观','Внешний вид'],
  'Legal notice':['Aviso legal','法律声明','Правовая информация'],
  'About':['Sobre','关于','О приложении'],
  'My IPTV provider':['Meu provedor IPTV','我的 IPTV 提供商','Мой IPTV-провайдер'],
  '🔊 Audio & language':['🔊 Áudio e idioma','🔊 音频与语言','🔊 Аудио и язык'],
  '💬 Subtitles':['💬 Legendas','💬 字幕','💬 Субтитры'],
  '✕ Off':['✕ Desativar','✕ 关闭','✕ Выкл'],
  'Off':['Desativar','关闭','Выкл'],
  'Single track active':['Faixa única ativa','当前仅一条音轨','Активна одна дорожка'],
  'No embedded subtitles':['Sem legendas embutidas','无内置字幕','Нет встроенных субтитров'],
  'No selectable tracks on this content/device.':['Não há faixas selecionáveis neste conteúdo/dispositivo.','此内容或设备没有可选轨道。','На этом контенте/устройстве нет доступных дорожек.'],
  'Press Recently added or Refresh to retry.':['Pressione Adicionados recentemente ou Atualizar para tentar novamente.','按“最近添加”或“刷新”重试。','Нажмите «Недавно добавленные» или «Обновить» для повтора.'],
  'Press Refresh or return Home.':['Pressione Atualizar ou volte ao Início.','按“刷新”或返回首页。','Нажмите «Обновить» или вернитесь на Главную.'],
  'No accessible additions with sufficient data.':['Não há adições acessíveis com dados suficientes.','没有足够数据的可访问新增项。','Нет доступных новинок с достаточными данными.'],
  'results · missing dates; order unverified for undated items':['resultados · datas incompletas; ordem não verificada para itens sem data','条结果 · 部分缺少日期，排序未验证','результатов · даты неполные'],
  'The recent folder is protected.':['A pasta de recentes está protegida.','最近添加文件夹已受保护。','Папка новинок защищена.'],
  'Fetching catalogue: no provider recent folder…':['Consultando catálogo: o provedor não tem pasta de recentes…','正在查询目录：提供商无最近文件夹…','Загрузка каталога…'],
  'Fetching recent additions…':['Consultando adições recentes…','正在加载最近添加…','Загрузка новинок…'],
  'Provider response timed out.':['O provedor não respondeu a tempo.','提供商响应超时。','Провайдер не ответил вовремя.'],
  'Invalid catalogue.':['Catálogo inválido.','无效目录。','Некорректный каталог.'],
  'Sorting recent additions…':['Ordenando adições recentes…','正在排序最近添加…','Сортировка новинок…'],
  'Sorting recent additions: ':['Ordenando adições recentes: ','正在排序最近添加：','Сортировка новинок: '],
  'Unable to fetch catalogue.':['Não foi possível consultar o catálogo.','无法获取目录。','Не удалось загрузить каталог.'],
  // Radio UI
  'Close Radio':['Fechar Rádio','关闭电台','Закрыть радио'],
  '+ Station':['+ Emissora','+ 添加电台','+ Станция'],
  'Worldwide':['Mundial','全球','Мир'],
  'Recents':['Recentes','最近播放','Недавние'],
  'My stations':['Minhas rádios','我的电台','Мои радио'],
  'Search station or genre…':['Buscar emissora ou gênero…','搜索电台或风格…','Поиск станции или жанра…'],
  'Search':['Buscar','搜索','Поиск'],
  'Select a station':['Selecione uma emissora','请选择一个电台','Выберите станцию'],
  'Paused':['Em pausa','已暂停','Пауза'],
  'Playing live':['Reproduzindo ao vivo','正在直播','В эфире'],
  'Sleep timer active: 30 minutes.':['Temporizador ativo: 30 minutos.','睡眠定时已开启：30 分钟。','Таймер сна активен: 30 минут.'],
  'Temporarily unavailable':['Temporariamente indisponível','暂时不可用','Временно недоступно'],
  'URL updated automatically':['URL atualizada automaticamente','链接已自动更新','Ссылка обновлена автоматически'],
  'Choose country':['Escolher país','选择国家/地区','Выбрать страну'],
  'Independent (0 IPTV sessions · Free)':['Independente (0 sessões IPTV · Grátis)','独立免费（0 IPTV 连接）','Независимо (0 сессий IPTV · Бесплатно)'],
  // Static Login / Catalog / Player UI
  'My profiles':['Meus perfis','我的配置','Мои профили'],
  'Back to catalog':['Voltar ao catálogo','返回目录','Назад в каталог'],
  'CJ License':['Licença CJ','CJ 许可证','Лицензия CJ'],
  'Update':['Atualização','更新','Обновление'],
  'Network':['Rede','网络','Сеть'],
  'Support':['Suporte','支持','Поддержка'],
  'Connect IPTV account':['Conectar conta IPTV','连接 IPTV 账户','Подключить IPTV'],
  'Enter your provider details or open Free Radio above.':['Digite os dados do seu provedor ou abra o Rádio grátis acima.','输入提供商信息，或点击上方免费电台。','Введите данные провайдера или откройте Бесплатное радио выше.'],
  'Access method':['Método de acesso','接入方式','Способ подключения'],
  'Profile name (optional)':['Nome do perfil (opcional)','配置名称（可选）','Имя профиля (необязательно)'],
  'Server URL or playlist link':['URL do servidor ou link','服务器地址或链接','URL сервера или ссылка'],
  'Username':['Usuário','用户名','Пользователь'],
  'Password':['Senha','密码','Пароль'],
  'Connect now':['Conectar agora','立即连接','Подключиться'],
  'Sign in':['Entrar','登录','Войти'],
  'Show / hide password':['Ver / ocultar senha','显示/隐藏密码','Показать / скрыть пароль'],
  'Play now':['Reproduzir agora','立即播放','Смотреть сейчас'],
  'Hide':['Ocultar','隐藏','Скрыть'],
  'Pause / Play':['Pausar / Reproduzir','暂停 / 播放','Пауза / Старт'],
  'List':['Lista','列表','Список'],
  'Audio':['Áudio','音轨','Аудио'],
  'Subtitles':['Legendas','字幕','Субтитры'],
  'Retry':['Tentar novamente','重试','Повторить'],
  'Cancel':['Cancelar','取消','Отмена'],
  'Controls':['Controles','控制','Управление'],
  'Start':['Início','开头','В начало'],
  'Continue watching':['Continuar assistindo','继续观看','Продолжить'],
  'Recently watched':['Vistos recentemente','最近观看','Недавно просмотренные'],
  'Check update':['Verificar atualização','检查更新','Проверить обновления'],
  'Receive mobile remote':['Receber controle do celular','接收手机遥控','Пульт с телефона'],
  'Your TV, movies, series and radio on one screen':['Sua TV, filmes, séries e rádio em uma só tela','直播电视、电影、剧集与电台尽在一屏','ТВ, фильмы, сериалы и радио на одном экране'],
  'Independent high-performance media player for Windows, macOS, Web, Android TV and mobile. Supports Xtream Codes, M3U/M3U Plus and free CJ Radio without IPTV.':['Reprodutor independente de alto desempenho para Windows, macOS, Web, Android TV e celulares. Compatível com Xtream Codes, M3U/M3U Plus e CJ Radio grátis sem IPTV.','适用于 Windows、macOS、网页、Android TV 和手机的高性能独立播放器。支持 Xtream Codes、M3U/M3U Plus 与免费 CJ 电台。','Независимый медиаплеер для Windows, macOS, Web, Android TV и смартфонов. Поддержка Xtream Codes, M3U/M3U Plus и бесплатного CJ Radio.'],
  'Add your TV service':['Adicione seu serviço de TV','添加您的电视服务','Добавьте ваш ТВ-сервис'],
  'Smart TV Media Player':['Reprodutor para Smart TV','智能电视播放器','Плеер для Smart TV'],
  'Select a channel':['Selecione um canal','选择一个频道','Выберите канал'],
  'Channels':['Canais','频道','Каналы'],
  'Episodes':['Episódios','剧集','Серии'],
  'Seasons':['Temporadas','季','Сезоны'],
  'Connecting…':['Conectando…','连接中…','Подключение…']
};

function tr(es,en,pt,zh,ru){
  if(curLang==='es')return es;
  if(curLang==='en')return en||es;
  if(curLang==='pt'&&pt)return pt;
  if(curLang==='zh'&&zh)return zh;
  if(curLang==='ru'&&ru)return ru;
  var idx=curLang==='pt'?0:(curLang==='zh'?1:2);
  var hit=DICT[en]||DICT[es];
  if(hit&&hit[idx])return hit[idx];
  // Pattern: Folders (N)
  var fm=/^Folders\s*\((\d+)\)$/.exec(en||'');
  if(fm)return (idx===0?'Pastas':idx===1?'文件夹':'Папки')+' ('+fm[1]+')';
  // Pattern: S<n>
  var sm=/^S(\d+)$/.exec(en||'');
  if(sm)return idx===0?('Temp. '+sm[1]):idx===1?('第 '+sm[1]+' 季'):('Сезон '+sm[1]);
  return en||es;
}

function setLang(code){
  var c=String(code||'es').toLowerCase().trim();
  if(CODES.indexOf(c)<0)c='es';
  curLang=c;
  try{localStorage.setItem('xtream_lang',c);}catch(e){}
  try{if(g.document&&g.document.documentElement)g.document.documentElement.lang=c;}catch(e){}
  return curLang;
}

var AUDIO_RE={
  es:/\b(es|spa|esp|es-419|es-es|es-mx|lat|latino|castellano|espa[nñ]ol|spanish)\b/i,
  en:/\b(en|eng|en-us|en-gb|english|ingl[eé]s)\b/i,
  pt:/\b(pt|por|pt-br|pt-pt|portugu[eê]s|portuguese|brasil)\b/i,
  zh:/\b(zh|chi|zho|cmn|yue|zh-cn|zh-tw|chinese|mandarin|cantonese)\b|中文|汉语|国语|國語/i,
  ru:/\b(ru|rus|ru-ru|russian)\b|русск/i
};

function matchesAudio(metaText){
  var re=AUDIO_RE[curLang]||AUDIO_RE.es;
  return re.test(String(metaText||''));
}

function pickPreferredAudioIndex(tracks,getMeta){
  if(!tracks||!tracks.length)return -1;
  var re=AUDIO_RE[curLang]||AUDIO_RE.es;
  for(var i=0;i<tracks.length;i++){
    var m=getMeta?getMeta(tracks[i]):((tracks[i].lang||tracks[i].language||'')+' '+(tracks[i].title||tracks[i].name||tracks[i].label||''));
    if(re.test(String(m||'')))return i;
  }
  return -1;
}

var TRACK_LANG_NAMES={
  spa:['Español','Spanish','Espanhol','西班牙语','Испанский'],
  es:['Español','Spanish','Espanhol','西班牙语','Испанский'],
  lat:['Español Latino','Latin Spanish','Espanhol Latino','拉美西班牙语','Испанский (Лат.)'],
  eng:['Inglés','English','Inglês','英语','Английский'],
  en:['Inglés','English','Inglês','英语','Английский'],
  por:['Portugués','Portuguese','Português','葡萄牙语','Португальский'],
  pt:['Portugués','Portuguese','Português','葡萄牙语','Португальский'],
  zho:['Chino','Chinese','Chinês','中文','Китайский'],
  chi:['Chino','Chinese','Chinês','中文','Китайский'],
  zh:['Chino','Chinese','Chinês','中文','Китайский'],
  rus:['Ruso','Russian','Russo','俄语','Русский'],
  ru:['Ruso','Russian','Russo','俄语','Русский'],
  fra:['Francés','French','Francês','法语','Французский'],
  fr:['Francés','French','Francês','法语','Французский'],
  ita:['Italiano','Italian','Italiano','意大利语','Итальянский'],
  it:['Italiano','Italian','Italiano','意大利语','Итальянский'],
  deu:['Alemán','German','Alemão','德语','Немецкий'],
  ger:['Alemán','German','Alemão','德语','Немецкий'],
  de:['Alemán','German','Alemão','德语','Немецкий'],
  jpn:['Japonés','Japanese','Japonês','日语','Японский'],
  ja:['Japonés','Japanese','Japonês','日语','Японский'],
  kor:['Coreano','Korean','Coreano','韩语','Корейский'],
  ko:['Coreano','Korean','Coreano','韩语','Корейский'],
  und:['Original','Original','Original','原声','Оригинал']
};

function fmtTrackLang(raw){
  var k=String(raw||'').toLowerCase().trim().split(/[-_]/)[0];
  var li=CODES.indexOf(curLang);if(li<0)li=0;
  var row=TRACK_LANG_NAMES[k];
  if(row)return row[li];
  return k?k.toUpperCase():'';
}

function setElText(id,val){
  var el=g.document&&g.document.getElementById(id);
  if(!el)return;
  var ico=el.getAttribute('data-cj-icon');
  if(ico&&g.CJIcons&&typeof g.CJIcons.setBtn==='function'){
    g.CJIcons.setBtn(el,ico,g.CJIcons.cleanText(val));
    return;
  }
  el.textContent=val;
}

function setLabelTitle(inputId,val){
  var inp=g.document&&g.document.getElementById(inputId);
  if(!inp)return;
  var lbl=inp.closest?inp.closest('label'):inp.parentNode;
  if(!lbl||lbl.tagName!=='LABEL')return;
  for(var i=0;i<lbl.childNodes.length;i++){
    if(lbl.childNodes[i].nodeType===3&&lbl.childNodes[i].nodeValue.trim()){
      lbl.childNodes[i].nodeValue=val;
      return;
    }
  }
}

function applyStaticDom(){
  if(!g.document)return;
  try{g.document.documentElement.lang=curLang;}catch(e){}
  // Login & top bar
  setElText('radioLogin','📻 '+tr('Radio Gratis','Free Radio'));
  setElText('remoteLogin','📱 '+tr('Control celular','Mobile remote'));
  setElText('profiles','👤 '+tr('Mis perfiles','My profiles'));
  setElText('settingsLogin','⚙ '+tr('Configuración','Settings'));
  setElText('returnCatalog','← '+tr('Volver al catálogo','Back to catalog'));
  setElText('licenseLogin','🎫 '+tr('Licencia CJ','CJ License'));
  setElText('updateLogin','↻ '+tr('Actualización','Update'));
  setElText('networkLogin','🌐 '+tr('Red','Network'));
  setElText('helpLogin','ⓘ '+tr('Ayuda','Help'));
  setElText('supportLogin','💬 '+tr('Soporte','Support')+' · +593 98 579 7412');
  setElText('submit','▶ '+tr('Conectar ahora','Connect now'));
  setElText('modalCancel',tr('Cancelar','Cancel'));
  // Hero text on desktop/web login
  var h1=g.document.querySelector('#login .cj-hero-left h1');
  if(h1)h1.textContent=tr('Tu TV, películas, series y radio en una sola pantalla','Your TV, movies, series and radio on one screen');
  var hSub=g.document.querySelector('#login .cj-hero-sub');
  if(hSub)hSub.textContent=tr('Reproductor independiente de alto rendimiento para Windows, macOS, Web, Android TV y celulares. Compatible con Xtream Codes, M3U/M3U Plus (HTTP y HTTPS) y CJ Radio gratis sin IPTV.','Independent high-performance media player for Windows, macOS, Web, Android TV and mobile. Supports Xtream Codes, M3U/M3U Plus and free CJ Radio without IPTV.');
  var fh=g.document.querySelector('#login .cj-form-head h2');
  if(fh)fh.textContent=tr('Conectar cuenta IPTV','Connect IPTV account');
  var fp=g.document.querySelector('#login .cj-form-head p');
  if(fp)fp.textContent=tr('Ingresa los datos de tu proveedor o abre Radio gratis arriba.','Enter your provider details or open Free Radio above.');
  setLabelTitle('method',tr('Método de acceso','Access method'));
  setLabelTitle('profile',tr('Nombre del perfil (opcional)','Profile name (optional)'));
  setLabelTitle('server',tr('URL del servidor o enlace','Server URL or playlist link'));
  setLabelTitle('user',tr('Usuario','Username'));
  setLabelTitle('password',tr('Contraseña','Password'));
  // Smart TV login / home shortcuts
  var tvH1=g.document.querySelector('#login .access h1, #login .panel h1');
  if(tvH1)tvH1.textContent=tr('Agrega tu servicio de TV','Add your TV service');
  setElText('homeFavorites','★ '+tr('Favoritos','Favorites'));
  setElText('homeContinue','▶ '+tr('Continuar viendo','Continue watching'));
  setElText('homeHistory',tr('Últimas vistas','Recently watched'));
  setElText('homeRecent',tr('Últimas añadidas','Recently added'));
  setElText('homeGuide',tr('Guía TV','TV Guide'));
  setElText('homeRadio',tr('Radio','Radio'));
  setElText('homeAccounts',tr('Cuentas / Perfiles','Accounts / Profiles'));
  setElText('guide',tr('Guía TV','TV Guide'));
  setElText('detailGuide',tr('Guía TV','TV Guide'));
  setElText('playerGuide',tr('Guía TV','TV Guide'));
  setElText('playerMore',tr('Más ⋯','More ⋯'));
  setElText('legalLogin',tr('Aviso legal','Legal notice'));
  // Catalog controls
  setElText('hideSidebarBtn','‹ '+tr('Ocultar','Hide'));
  setElText('backFolders','‹ '+tr('Carpetas','Folders'));
  setElText('cjHeroPlay','▶ '+tr('Reproducir ahora','Play now'));
  // Player controls
  setElText('back','← '+tr('Volver','Back'));
  setElText('prevItem','⏮ '+tr('Anterior','Previous'));
  setElText('restartItem','↺ '+tr('Inicio','Start'));
  setElText('toggle','⏯ '+tr('Pausa / Play','Pause / Play'));
  setElText('nextItem','⏭ '+tr('Siguiente','Next'));
  setElText('audio','🔊 '+tr('Audio','Audio'));
  setElText('subtitles','💬 '+tr('Subtítulos','Subtitles'));
  setElText('retry','↻ '+tr('Reintentar','Retry'));
  setElText('hideControls',tr('Ocultar','Hide'));
  setElText('showControls',tr('Controles','Controls'));
}

g.CJI18n={
  codes:CODES,
  names:NAMES,
  badges:BADGES,
  lang:function(){return curLang;},
  isEn:function(){return curLang==='en';},
  badge:function(){return BADGES[curLang]||'ES';},
  setLang:setLang,
  tr:tr,
  matchesAudio:matchesAudio,
  pickPreferredAudioIndex:pickPreferredAudioIndex,
  fmtTrackLang:fmtTrackLang,
  applyStaticDom:applyStaticDom
};
})(typeof window!=='undefined'?window:globalThis);
