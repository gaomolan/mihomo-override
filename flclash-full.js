/**
 * 个人自用多订阅覆写脚本（FlClash Concord 内核版）
 * GitHub 直链：https://raw.githubusercontent.com/gaomolan/mihomo-override/main/flclash-full.js
 * 国内加速链接：https://fastly.jsdelivr.net/gh/gaomolan/mihomo-override@main/flclash-full.js
 *
 * 自动由 build.mjs 从 bett-full.js 生成，请勿直接手改。
 * 按 FlClash/Concord 兼容性裁剪：移除 Bettbox 专用常量、external-controller、external-ui、
 * external-ui-url、tun.stack / tun.auto-redirect、sniffer、inline rule-provider 等字段；
 * 显式写入 Concord 兼容的 tun（congestion-controller: bbr），strict-route 设为 false
 * 以便 Windows 访问局域网 OpenWrt；可选生成地区智能选择（Smart）组。
 * 配套要求：FlClash 扩展模式选「脚本模式」，DNS / TUN 覆写项留空。
 */

// --- 静态配置区域 ---

// 组合订阅使用节点名前缀区分来源。
// 加订阅只改 sourceNames 一行（写裸名）；改前缀格式只改 prefixFormat 一行。
const sourceNames = ['sc', 'cx', 'fy'];
const prefixFormat = (name) => `[${name}]`;
const sourcePrefixes = sourceNames.map(prefixFormat);

/**
 * 自定义配置选项
 * true = 启用
 * false = 禁用
 */
const ruleOptionsEnable = {
  // 基础策略组
  手动选择: true, // 是否启用手动选择策略组
  自动选择: true, // 是否启用自动选择策略组

  // 以下为分流策略配置
  净化拦截: true, // 广告与跟踪端点
  Claude: true, // Anthropic 专用出口
  TikTok: true, // TikTok
  Twitter: true, // X（Twitter）平台
  Telegram: true, // Telegram 平台
  Social: true, // Signal / Line / Discord
  Streaming: true, // 音视频平台
  Download: true, // 境外网盘与开发端点
  Games: true, // 境外游戏服务
  成人: true, // 成人内容分流（category-porn + Hentai-Park 中文长尾）
  PayPal: true, // PayPal 风控出口
  IBKR: true, // 盈透证券
  Schwab: true, // 嘉信理财
  iFast: true, // iFast
  Crypto: true, // 加密货币平台
  港新金融: true, // 港新银行与券商
  国际银行: true, // 境外银行与支付
  异地组网: true, // 远程互联
  远控工具: true, // 远程控制与穿透

  // 以下为非分流策略配置
  FCM: true, // GoogleFCM服务
  生成地区自动选择组: true, // 是否生成地区自动选择策略组
  生成地区智能选择组: false, // 是否生成地区智能选择（Smart）策略组（Concord 原生支持）
  隐藏地区手动选择组: false, // 是否隐藏地区手动选择策略组
  隐藏低倍率节点组: false, // 是否隐藏低倍率节点策略组
  生成高低倍率组: true, // 是否生成低倍率/高倍率策略组
  生成家宽节点组: true, // 是否生成家宽（住宅/原生 IP）节点策略组
  分流组添加所有节点: false, // 是否为分流策略组添加所有节点
  过滤低倍率节点: false, // 是否过滤低倍率节点
  过滤高倍率节点: false, // 是否过滤高倍率节点
  过滤非地区节点: true, // 是否过滤非地区节点
  屏蔽代理QUIC流量: false, // 是否屏蔽非国内目标的 QUIC 流量
  代理IPV4优先: false, // 是否将订阅节点统一为 IPv4 优先
  代理IPV6优先: false, // 是否将订阅节点统一为 IPv6 优先
  IPv6总闸: false, // 是否开启 IPv6：顶层与 DNS 层联动翻转
  链式代理: false, // 是否启用链式代理（自定义节点作为落地节点）
};

// 定义前置规则
const prefixRules = [
  // 私有网络直连
  'RULE-SET,private,DIRECT',
  'RULE-SET,private_ip,DIRECT,no-resolve',

  // 国内直连
  'RULE-SET,cn,CN 直连',
  'RULE-SET,games_cn,CN 直连',
  'RULE-SET,steam_cn,CN 直连',
  'RULE-SET,game_download_cn,CN 直连',
  'RULE-SET,synology,CN 直连',
  'RULE-SET,apple_cn,CN 直连',
  'RULE-SET,microsoft_cn,CN 直连',
  'DOMAIN,fsend.cn,CN 直连',
  'DOMAIN,international-gfe.download.nvidia.com,CN 直连',
  'DOMAIN-SUFFIX,ctaiot.com,CN 直连',
];

// 此处添加自定义节点，填入下方[]内（可选，留空则不生成“自建节点”策略组）
// 自定义节点不参与节点过滤与 hosts 改写；与订阅节点（标准化后）重名时自动添加“自建-”前缀
// 示例：
// const customizeProxies = [
//   {
//     name: '自建-日本-01',
//     type: 'vmess',
//     server: '5.6.7.8',
//     port: 443,
//     uuid: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
//     alterId: 0,
//     cipher: 'auto',
//     tls: true,
//     servername: 'example.com',
//     network: 'ws',
//     'ws-opts': {
//       path: '/path',
//       headers: { Host: 'example.com' },
//     },
//   },
// ];
const customizeProxies = [];

// 链式代理启用时，自定义节点的 dialer-proxy 引用目标
const dialerProxyName = '链式中转';

// 定义全局排除节点的正则表达式，用于排除非地区节点
const excludeFilter =
  /群|返利|循环|官网|客服|网站|网址|获取|订阅|流量|到期|机场|下次|版本|官址|备用|过期|已用|联系|邮箱|工单|贩卖|通知|倒卖|防止|地址|频道|电报|无法|说明|提示|访问|支持|教程|关注|更新|作者|加入|超时|收藏|优惠|福利|邀请|好友|失联|选择|剩余|公益|发布|DIZTNA|通路|登录|禁止|定时|渠道|牢记|永久|余额|阁下|本站|刷新|导航|建议|重置|以下|过滤|⚠️|@|t\.me\/\+|\bexpire\b|\bhttps?:\/\/|\.com|\btraffic\b/iu;

// 屏蔽代理QUIC流量
const blockForeignQuic = [
  'AND,((NETWORK,UDP),(DST-PORT,443),(NOT,((OR,((RULE-SET,cn),(RULE-SET,cn_ip,no-resolve)))))),REJECT',
];

// 直连节点
const directProxies = [
  {
    name: '🇨🇳 直连 | 仅IPv4',
    type: 'direct',
    'ip-version': 'ipv4',
  },
  {
    name: '🇨🇳 直连 | 双栈',
    type: 'direct',
  },
  {
    name: '🇨🇳 直连 | IPv4优先',
    type: 'direct',
    'ip-version': 'ipv4-prefer',
  },
  {
    name: '🇨🇳 直连 | IPv6优先',
    type: 'direct',
    'ip-version': 'ipv6-prefer',
  },
  {
    name: '🇨🇳 直连 | 仅IPv6',
    type: 'direct',
    'ip-version': 'ipv6',
  },
];

// 图标 URL 公共前缀
const iconBaseUrl = 'https://fastly.jsdelivr.net/gh/aaANDkk/Qure_Style_SVG@main/icon/svg/';
const myclashIconBaseUrl = 'https://fastly.jsdelivr.net/gh/AIsouler/MyClash@main/Icons/svg/';
const oasisicIconBaseUrl = 'https://fastly.jsdelivr.net/gh/Hawaiine/Oasisic-Icons@main/icons/';

// 规则集 URL 公共前缀
const mgsBaseUrl = 'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geosite/';
const mgiBaseUrl = 'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geoip/';
const awaBaseUrl = 'https://fastly.jsdelivr.net/gh/TG-Twilight/AWAvenue-Ads-Rule@main/Filters/';
const sukBaseUrl = 'https://fastly.jsdelivr.net/gh/SukkaLab/ruleset.skk.moe@master/Clash/';
const accBaseUrl = 'https://fastly.jsdelivr.net/gh/Accademia/Additional_Rule_For_Clash@main/Bank/';
const fakeIpFilterUrl = 'https://fastly.jsdelivr.net/gh/wwqgtxx/clash-rules@release/fakeip-filter.mrs';

// 定义地区策略组
const regionDefinitions = [
  {
    name: 'HKG',
    splitBySource: true,
    flag: '🇭🇰',
    regex: /🇭🇰|香港|(?<![A-Za-z])HKG?(?![A-Za-z])|hong\s*kong/i,
    icon: `${iconBaseUrl}common/HK.svg`,
  },
  {
    name: 'SGP',
    splitBySource: true,
    flag: '🇸🇬',
    regex: /🇸🇬|新加坡|狮城|(?<![A-Za-z])SGP?(?![A-Za-z])|singapore/i,
    icon: `${iconBaseUrl}common/SG.svg`,
  },
  {
    name: 'TWN',
    splitBySource: true,
    flag: '🇹🇼',
    regex: /🇹🇼|台湾|台北|高雄|(?<![A-Za-z])TWN?(?![A-Za-z])|taiwan/i,
    icon: `${iconBaseUrl}common/TW.svg`,
  },
  {
    name: 'USA',
    splitBySource: true,
    flag: '🇺🇸',
    regex:
      /🇺🇸|美国|纽约|洛杉矶|旧金山|芝加哥|休斯顿|迈阿密|西雅图|波士顿|华盛顿|拉斯维加斯|圣何塞|(?<![A-Za-z])USA?(?![A-Za-z])|america|united\s*states/i,
    icon: `${iconBaseUrl}common/US.svg`,
  },
  {
    name: 'JPN',
    splitBySource: true,
    flag: '🇯🇵',
    regex: /🇯🇵|日本|东京|大阪|京都|(?<![A-Za-z])JPN?(?![A-Za-z])|japan/i,
    icon: `${iconBaseUrl}common/JP.svg`,
  },
  {
    name: 'KOR',
    flag: '🇰🇷',
    regex: /🇰🇷|韩国|韓國|首尔|首爾|(?<![A-Za-z])KOR?(?![A-Za-z])|korea|seoul/i,
    icon: `${iconBaseUrl}common/KR.svg`,
  },
];

// 定义倍率策略组
const lowRateRegionName = 'LowRate';
const highRateRegionName = 'HighRate';

const rateRegionDefinitions = [
  {
    name: lowRateRegionName,
    regex:
      /^(?!.*(?:剩|期)).*(?:(?<![\d.])0(\.[0-5]|[*×✕✖⨯⨉x倍]))|(?:[*×✕✖⨯⨉x]0(?!\.))|^(?!.*(?:客户端|软件)).*下载|低倍|免费|实验性|(?<![A-Za-z])free(?![A-Za-z])/i,
    icon: `${iconBaseUrl}common/Available(1).svg`,
  },
  {
    name: highRateRegionName,
    regex:
      /(?:[*×✕✖⨯⨉x](?:[2-9]\d*|[1-9]\d+)(?:\.\d+)?)|(?:(?<![\d.])(?:[2-9]\d*|[1-9]\d+)(?:\.\d+)?(?:倍|[*×✕✖⨯⨉x]))/i,
    icon: `${iconBaseUrl}common/Global.svg`,
  },
];

// 定义家宽（住宅/原生 IP）节点策略组
const homeRegionName = '家宽节点';

const homeRegionDefinitions = [
  {
    name: homeRegionName,
    regex: /家宽|住宅|原生\s*IP|家庭宽带|\bISP\b|\bRES\b|residential/i,
    icon: `${iconBaseUrl}common/Global.svg`,
  },
];

// 全部策略组定义（地区 + 倍率 + 家宽），统一用于节点匹配与归类
const allRegionDefinitions = [...regionDefinitions, ...rateRegionDefinitions, ...homeRegionDefinitions];

// Rule Providers 通用配置
// Concord 版：不写入 rule-provider 的 proxy 字段，避免 unknown_key 告警。
const ruleProviderCommonDomain = {
  type: 'http',
  format: 'mrs',
  interval: 86400,
  behavior: 'domain',
};
const ruleProviderCommonIpcidr = {
  type: 'http',
  format: 'mrs',
  interval: 86400,
  behavior: 'ipcidr',
};
const ruleProviderCommonText = {
  type: 'http',
  format: 'text',
  interval: 86400,
  behavior: 'domain',
};
const ruleProviderCommonTextClassical = {
  type: 'http',
  format: 'text',
  interval: 86400,
  behavior: 'classical',
};
const ruleProviderCommonYamlClassical = {
  type: 'http',
  format: 'yaml',
  interval: 86400,
  behavior: 'classical',
};

// 定义基础 Rule Providers
const baseRuleProviders = {
  cn: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}cn.mrs`,
    path: './ruleset/cn.mrs',
  },
  cn_ip: {
    ...ruleProviderCommonIpcidr,
    url: `${mgiBaseUrl}cn.mrs`,
    path: './ruleset/cn_ip.mrs',
  },
  private: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}private.mrs`,
    path: './ruleset/private.mrs',
  },
  private_ip: {
    ...ruleProviderCommonIpcidr,
    url: `${mgiBaseUrl}private.mrs`,
    path: './ruleset/private_ip.mrs',
  },
  fakeip_filter: {
    ...ruleProviderCommonDomain,
    url: fakeIpFilterUrl,
    path: './ruleset/fakeip-filter.mrs',
  },
  apple_cn: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}apple@cn.mrs`,
    path: './ruleset/apple_cn.mrs',
  },
  microsoft_cn: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}microsoft@cn.mrs`,
    path: './ruleset/microsoft_cn.mrs',
  },
  douyin: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}douyin.mrs`,
    path: './ruleset/douyin.mrs',
  },
  steam_cn: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}steam@cn.mrs`,
    path: './ruleset/steam_cn.mrs',
  },
  game_download_cn: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-game-platforms-download@cn.mrs`,
    path: './ruleset/game_download_cn.mrs',
  },
  games_cn: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-games-cn.mrs`,
    path: './ruleset/games_cn.mrs',
  },
  synology: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}synology.mrs`,
    path: './ruleset/synology.mrs',
  },
  remote_mesh: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}tailscale.mrs`,
    path: './ruleset/remote_mesh.mrs',
  },
  remote_control: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-remote-control.mrs`,
    path: './ruleset/remote_control.mrs',
  },
};

// 策略组公共配置
// Concord 版：移除 expected-status，避免 unknown_key 告警。
const groupBaseOption = {
  timeout: 5000,
  url: 'https://cp.cloudflare.com/generate_204',
  'max-failed-times': 3,
  'empty-fallback': 'REJECT',
};

// select策略组通用配置
const selectBaseOption = {
  ...groupBaseOption,
  type: 'select',
};

// url-test策略组通用配置
const urlTestBaseOption = {
  ...groupBaseOption,
  type: 'url-test',
  interval: 600,
  lazy: true,
  tolerance: 50,
  'exclude-type': 'direct',
  icon: `${iconBaseUrl}common/Auto.svg`,
  hidden: true,
};

// smart策略组通用配置（Concord 原生支持：不写 policy-priority）
const smartBaseOption = {
  ...groupBaseOption,
  type: 'smart',
  interval: 600,
  lazy: true,
  tolerance: 50,
  'exclude-type': 'direct',
  icon: `${myclashIconBaseUrl}Smart.svg`,
  hidden: true,
};

// 定义基础策略组
const baseGroups = [
  {
    name: '手动选择',
    baseOption: selectBaseOption,
    includeAll: true,
    rejectFirst: true,
    icon: `${iconBaseUrl}common/Static.svg`,
  },
  {
    name: '自动选择',
    baseOption: urlTestBaseOption,
    includeAll: true,
    icon: `${iconBaseUrl}common/Auto.svg`,
  },
];

// 定义分流策略组配置
const serviceConfigs = [
  ...baseGroups,
  {
    name: '净化拦截',
    baseOption: selectBaseOption,
    reject: true,
    priority: true,
    providers: {
  ads_awavenue: {
    ...ruleProviderCommonDomain,
    url: `${awaBaseUrl}AWAvenue-Ads-Rule-Clash-No.Unwelcome.mrs`,
    path: './ruleset/ads_awavenue.mrs',
  },
    },
    icon: `${myclashIconBaseUrl}AdBlock.svg`,
    rules: [
      // TelemetryCleaner：设备自注册及遥测端点。
      'DOMAIN,a.fxltsbl.com,净化拦截',
      'DOMAIN,b.fxltsbl.com,净化拦截',
      'DOMAIN,auc.fxltsbl.com,净化拦截',
      'DOMAIN,dm.wo.com.cn,净化拦截',
      'DOMAIN,typdm.tydevice.com,净化拦截',
      'DOMAIN,zzhc.vnet.cn,净化拦截',
      'DOMAIN,f-up.vivo.com.cn,净化拦截',
      'DOMAIN,ro-up.vivo.com.cn,净化拦截',
      'DOMAIN,err-up.vivo.com.cn,净化拦截',
      'DOMAIN,vcodevisual.vivo.xyz,净化拦截',
      'DOMAIN,qcc.qualcomm.cn,净化拦截',
      'DOMAIN,qcc.qualcomm.com,净化拦截',
      'DOMAIN-REGEX,^moni-[a-z0-9-]*stsdk\\.vivo\\.com\\.cn$,净化拦截',
      // Android 系统组件，仅在客户端能识别进程时匹配。
      'PROCESS-NAME,com.mobiletools.systemhelper,净化拦截',
      'PROCESS-NAME,com.oppo.ctautoregist,净化拦截',
      'PROCESS-NAME,com.coloros.regservice,净化拦截',
      'PROCESS-NAME,com.oplus.olc,净化拦截',
      'PROCESS-NAME,com.xiaomi.registration,净化拦截',
      'PROCESS-NAME,com.miui.dmregservice,净化拦截',
      'PROCESS-NAME,com.xiaomi.security.onetrack,净化拦截',
      'PROCESS-NAME,com.miui.misightservice,净化拦截',
      'PROCESS-NAME,com.miui.analytics,净化拦截',
      'PROCESS-NAME,com.vivo.devicereg,净化拦截',
      'PROCESS-NAME,com.huawei.android.UEInfoCheck,净化拦截',
      'PROCESS-NAME,com.huawei.android.AutoRegSms,净化拦截',
      'PROCESS-NAME,com.huawei.regservice,净化拦截',
      'PROCESS-NAME,com.hihonor.android.UEInfoCheck,净化拦截',
      'PROCESS-NAME,com.hihonor.android.AutoRegSms,净化拦截',
      'PROCESS-NAME,com.hihonor.regservice,净化拦截',
      'PROCESS-NAME,com.meizu.regservice,净化拦截',
      'PROCESS-NAME,com.bbk.iqoo.logsystem,净化拦截',
      'PROCESS-NAME,com.vivo.networkimprove,净化拦截',
      'PROCESS-NAME,com.qti.qcc,净化拦截',
      'PROCESS-NAME,com.vivo.nps,净化拦截',
      'PROCESS-NAME,com.vivo.epm,净化拦截',
      'PROCESS-NAME,com.vivo.magazine,净化拦截',
      'PROCESS-NAME,com.qualcomm.qti.devicestatisticsservice,净化拦截',
      'PROCESS-NAME,com.vivo.aiengine:vcode,净化拦截',
      'PROCESS-NAME,com.motorola.regservice,净化拦截',
      'PROCESS-NAME,com.miui.daemon,净化拦截',
      'PROCESS-NAME,com.miui.guardprovider,净化拦截',
      'RULE-SET,ads_awavenue,净化拦截',
    ],
  },
  {
    name: 'FCM',
    baseOption: selectBaseOption,
    direct: true,
    directFirst: true,
    providers: {
  googlefcm: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}googlefcm.mrs`,
    path: './ruleset/googlefcm.mrs',
  },
    },
    icon: `${myclashIconBaseUrl}Fcm.svg`,
    rules: [
      'RULE-SET,googlefcm,FCM',
    ],
  },
  {
    name: 'Claude',
    baseOption: selectBaseOption,
    rejectFirst: true,
    providers: {
  anthropic: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}anthropic.mrs`,
    path: './ruleset/anthropic.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Anthropic.svg`,
    rules: [
      'RULE-SET,anthropic,Claude',
      // Concord 版：原 inline rule-provider anthropic_core 改为普通域名规则，避免 inline 类型告警。
      'DOMAIN-SUFFIX,anthropic.com,Claude',
      'DOMAIN-SUFFIX,claude.ai,Claude',
    ],
  },
  {
    name: 'AI',
    baseOption: selectBaseOption,
    alwaysOn: true,
    providers: {
  ai_foreign: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-ai-!cn.mrs`,
    path: './ruleset/ai_foreign.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Antigravity.svg`,
    rules: [
      'RULE-SET,ai_foreign,AI',
      // Concord 版：原 inline rule-provider tech_forums 改为普通域名规则，避免 inline 类型告警。
      'DOMAIN-SUFFIX,v2ex.com,AI',
      'DOMAIN-SUFFIX,v2ex.co,AI',
      'DOMAIN-SUFFIX,linux.do,AI',
      'DOMAIN-SUFFIX,ldstatic.com,AI',
      'DOMAIN-SUFFIX,linuxdo.org,AI',
      'DOMAIN-SUFFIX,nodeseek.com,AI',
      'DOMAIN-SUFFIX,nodeseek.org,AI',
      'DOMAIN-SUFFIX,deepflood.com,AI',
      'DOMAIN-SUFFIX,nodeget.com,AI',
      'DOMAIN-SUFFIX,nodeimage.com,AI',
      'DOMAIN-SUFFIX,nodequality.com,AI',
      'DOMAIN-SUFFIX,nodehatch.com,AI',
      'DOMAIN-SUFFIX,seek.li,AI',
      'DOMAIN-SUFFIX,22112211.xyz,AI',
      'DOMAIN-SUFFIX,naixi.net,AI',
      'DOMAIN-SUFFIX,naixi.org,AI',
      'DOMAIN,naixicdn.trafficmanager.net,AI',
      'DOMAIN,naixi.trafficmanager.net,AI',
      'DOMAIN-SUFFIX,hostloc.com,AI',
      'DOMAIN-SUFFIX,1point3acres.com,AI',
    ],
  },
  {
    name: 'Google',
    baseOption: selectBaseOption,
    alwaysOn: true,
    providers: {
  google: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}google.mrs`,
    path: './ruleset/google.mrs',
  },
  google_ip: {
    ...ruleProviderCommonIpcidr,
    url: `${mgiBaseUrl}google.mrs`,
    path: './ruleset/google_ip.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Google.svg`,
    rules: [
      'RULE-SET,google,Google',
    ],
    ipRules: [
      'RULE-SET,google_ip,Google',
    ],
  },
  {
    name: 'Meta',
    baseOption: selectBaseOption,
    alwaysOn: true,
    providers: {
  meta: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}meta.mrs`,
    path: './ruleset/meta.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Meta.svg`,
    rules: [
      'RULE-SET,meta,Meta',
    ],
  },
  {
    name: 'Microsoft',
    baseOption: selectBaseOption,
    alwaysOn: true,
    direct: true,
    providers: {
  microsoft: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}microsoft.mrs`,
    path: './ruleset/microsoft.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Microsoft.svg`,
    rules: [
      'RULE-SET,microsoft,Microsoft',
    ],
  },
  {
    name: 'Apple',
    baseOption: selectBaseOption,
    alwaysOn: true,
    direct: true,
    providers: {
  apple: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}apple.mrs`,
    path: './ruleset/apple.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Apple%281%29.svg`,
    rules: [
      'RULE-SET,apple,Apple',
    ],
  },
  {
    name: 'TikTok',
    baseOption: selectBaseOption,
    providers: {
  tiktok: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}tiktok@!cn.mrs`,
    path: './ruleset/tiktok.mrs',
  },
    },
    icon: `${iconBaseUrl}common/TikTok.svg`,
    rules: [
      'RULE-SET,tiktok,TikTok',
    ],
  },
  {
    name: 'PayPal',
    baseOption: selectBaseOption,
    directFirst: true,
    passAfterDirect: true,
    providers: {
  paypal: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}paypal.mrs`,
    path: './ruleset/paypal.mrs',
  },
    },
    icon: `${iconBaseUrl}common/PayPal.svg`,
    rules: [
      'RULE-SET,paypal,PayPal',
    ],
  },
  {
    name: 'Twitter',
    baseOption: selectBaseOption,
    providers: {
  twitter: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}twitter.mrs`,
    path: './ruleset/twitter.mrs',
  },
  twitter_ip: {
    ...ruleProviderCommonIpcidr,
    url: `${mgiBaseUrl}twitter.mrs`,
    path: './ruleset/twitter_ip.mrs',
  },
    },
    icon: `${iconBaseUrl}common/X(1).svg`,
    rules: [
      'RULE-SET,twitter,Twitter',
    ],
    ipRules: [
      'RULE-SET,twitter_ip,Twitter',
    ],
  },
  {
    name: 'Telegram',
    baseOption: selectBaseOption,
    providers: {
  telegram: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}telegram.mrs`,
    path: './ruleset/telegram.mrs',
  },
  telegram_ip: {
    ...ruleProviderCommonIpcidr,
    url: `${mgiBaseUrl}telegram.mrs`,
    path: './ruleset/telegram_ip.mrs',
  },
    },
    icon: `${iconBaseUrl}common/TelegramX.svg`,
    rules: [
      'RULE-SET,telegram,Telegram',
    ],
    ipRules: [
      'RULE-SET,telegram_ip,Telegram',
    ],
  },
  {
    name: 'IBKR',
    baseOption: selectBaseOption,
    directFirst: true,
    passAfterDirect: true,
    providers: {
  ibkr: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}ibkr.mrs`,
    path: './ruleset/ibkr.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Bitcoin.svg`,
    rules: [
      'RULE-SET,ibkr,IBKR',
    ],
  },
  {
    name: 'Schwab',
    baseOption: selectBaseOption,
    directFirst: true,
    passAfterDirect: true,
    providers: {
  schwab: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}schwab.mrs`,
    path: './ruleset/schwab.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Bitcoin.svg`,
    rules: [
      'RULE-SET,schwab,Schwab',
    ],
  },
  {
    name: 'iFast',
    baseOption: selectBaseOption,
    directFirst: true,
    passAfterDirect: true,
    providers: {
  ifast: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}ifast.mrs`,
    path: './ruleset/ifast.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Bitcoin.svg`,
    rules: [
      'RULE-SET,ifast,iFast',
    ],
  },
  {
    name: 'Crypto',
    baseOption: selectBaseOption,
    directFirst: true,
    passAfterDirect: true,
    providers: {
  cryptocurrency: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-cryptocurrency.mrs`,
    path: './ruleset/cryptocurrency.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Bitcoin.svg`,
    rules: [
      'RULE-SET,cryptocurrency,Crypto',
    ],
  },
  {
    name: 'Social',
    baseOption: selectBaseOption,
    providers: {
  signal: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}signal.mrs`,
    path: './ruleset/signal.mrs',
  },
  line: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}line.mrs`,
    path: './ruleset/line.mrs',
  },
  discord: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}discord.mrs`,
    path: './ruleset/discord.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Line.svg`,
    rules: [
      'RULE-SET,signal,Social',
      'RULE-SET,line,Social',
      'RULE-SET,discord,Social',
    ],
  },
  {
    name: 'Streaming',
    baseOption: selectBaseOption,
    providers: {
  youtube: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}youtube.mrs`,
    path: './ruleset/youtube.mrs',
  },
  apple_tvplus: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}apple-tvplus.mrs`,
    path: './ruleset/apple-tvplus.mrs',
  },
  apple_music: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}apple-music.mrs`,
    path: './ruleset/apple-music.mrs',
  },
  netflix: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}netflix.mrs`,
    path: './ruleset/netflix.mrs',
  },
  netflix_ip: {
    ...ruleProviderCommonIpcidr,
    url: `${mgiBaseUrl}netflix.mrs`,
    path: './ruleset/netflix_ip.mrs',
  },
  disney: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}disney.mrs`,
    path: './ruleset/disney.mrs',
  },
  hbo: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}hbo.mrs`,
    path: './ruleset/hbo.mrs',
  },
  primevideo: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}primevideo.mrs`,
    path: './ruleset/primevideo.mrs',
  },
  spotify: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}spotify.mrs`,
    path: './ruleset/spotify.mrs',
  },
  twitch: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}twitch.mrs`,
    path: './ruleset/twitch.mrs',
  },
    },
    icon: `${iconBaseUrl}common/YouTube.svg`,
    earlyRules: [
      'RULE-SET,youtube,Streaming',
      'RULE-SET,apple_tvplus,Streaming',
      'RULE-SET,apple_music,Streaming',
    ],
    rules: [
      'RULE-SET,netflix,Streaming',
      'RULE-SET,disney,Streaming',
      'RULE-SET,hbo,Streaming',
      'RULE-SET,primevideo,Streaming',
      'RULE-SET,spotify,Streaming',
      'RULE-SET,twitch,Streaming',
    ],
    ipRules: [
      'RULE-SET,netflix_ip,Streaming',
    ],
  },
  {
    name: 'Download',
    baseOption: selectBaseOption,
    passAfterDefault: true,
    providers: {
  netdisk_foreign: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-netdisk-!cn.mrs`,
    path: './ruleset/netdisk_foreign.mrs',
  },
  download_sukka_domain: {
    ...ruleProviderCommonText,
    url: `${sukBaseUrl}domainset/download.txt`,
    path: './ruleset/download_sukka_domain.txt',
  },
  download_sukka_classical: {
    ...ruleProviderCommonTextClassical,
    url: `${sukBaseUrl}non_ip/download.txt`,
    path: './ruleset/download_sukka_classical.txt',
  },
    },
    icon: `${iconBaseUrl}common/PikPak.svg`,
    rules: [
      'RULE-SET,netdisk_foreign,Download',
      'RULE-SET,download_sukka_domain,Download',
      'RULE-SET,download_sukka_classical,Download',
    ],
  },
  {
    name: 'Games',
    baseOption: selectBaseOption,
    passAfterDefault: true,
    providers: {
  games_foreign: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-games-!cn.mrs`,
    path: './ruleset/games_foreign.mrs',
  },
    },
    icon: `${iconBaseUrl}common/Game.svg`,
    rules: [
      'RULE-SET,games_foreign,Games',
    ],
  },
  {
    name: '成人',
    baseOption: selectBaseOption,
    providers: {
  adult_foreign: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-porn.mrs`,
    path: './ruleset/adult_foreign.mrs',
  },
  adult_cn: {
    ...ruleProviderCommonYamlClassical,
    url: 'https://fastly.jsdelivr.net/gh/geekhuashan/Proxy-Rules@master/hentai-park.yaml',
    path: './ruleset/adult_cn.yaml',
  },
    },
    icon: `${iconBaseUrl}common/Pornhub(2).svg`,
    rules: [
      'RULE-SET,adult_foreign,成人',
      'RULE-SET,adult_cn,成人',
    ],
  },
  {
    name: '港新金融',
    baseOption: selectBaseOption,
    directFirst: true,
    passAfterDirect: true,
    providers: {
  futu: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}futu.mrs`,
    path: './ruleset/futu.mrs',
  },
  itiger: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}itiger.mrs`,
    path: './ruleset/itiger.mrs',
  },
  longbridge: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}longbridge.mrs`,
    path: './ruleset/longbridge.mrs',
  },
  hsbc: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}hsbc.mrs`,
    path: './ruleset/hsbc.mrs',
  },
  standardchartered: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}standardchartered.mrs`,
    path: './ruleset/standardchartered.mrs',
  },
  BankHK: {
    ...ruleProviderCommonYamlClassical,
    url: `${accBaseUrl}BankHK.yaml`,
    path: './ruleset/BankHK.yaml',
  },
  BankSG: {
    ...ruleProviderCommonYamlClassical,
    url: `${accBaseUrl}BankSG.yaml`,
    path: './ruleset/BankSG.yaml',
  },
    },
    icon: `${iconBaseUrl}common/HSBC.svg`,
    rules: [
      'RULE-SET,futu,港新金融',
      'RULE-SET,itiger,港新金融',
      'RULE-SET,longbridge,港新金融',
      'RULE-SET,hsbc,港新金融',
      'RULE-SET,standardchartered,港新金融',
      'RULE-SET,BankHK,港新金融',
      'RULE-SET,BankSG,港新金融',
    ],
  },
  {
    name: '国际银行',
    baseOption: selectBaseOption,
    directFirst: true,
    passAfterDirect: true,
    providers: {
  stripe: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}stripe.mrs`,
    path: './ruleset/stripe.mrs',
  },
  wise: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}wise.mrs`,
    path: './ruleset/wise.mrs',
  },
  BankUS: {
    ...ruleProviderCommonYamlClassical,
    url: `${accBaseUrl}BankUS.yaml`,
    path: './ruleset/BankUS.yaml',
  },
  BankUK: {
    ...ruleProviderCommonYamlClassical,
    url: `${accBaseUrl}BankUK.yaml`,
    path: './ruleset/BankUK.yaml',
  },
  BankDE: {
    ...ruleProviderCommonYamlClassical,
    url: `${accBaseUrl}BankDE.yaml`,
    path: './ruleset/BankDE.yaml',
  },
  BankFR: {
    ...ruleProviderCommonYamlClassical,
    url: `${accBaseUrl}BankFR.yaml`,
    path: './ruleset/BankFR.yaml',
  },
  BankNL: {
    ...ruleProviderCommonYamlClassical,
    url: `${accBaseUrl}BankNL.yaml`,
    path: './ruleset/BankNL.yaml',
  },
  BankJP: {
    ...ruleProviderCommonYamlClassical,
    url: `${accBaseUrl}BankJP.yaml`,
    path: './ruleset/BankJP.yaml',
  },
    },
    icon: `${iconBaseUrl}common/Global.svg`,
    rules: [
      'RULE-SET,stripe,国际银行',
      'RULE-SET,wise,国际银行',
      'RULE-SET,BankUS,国际银行',
      'RULE-SET,BankUK,国际银行',
      'RULE-SET,BankDE,国际银行',
      'RULE-SET,BankFR,国际银行',
      'RULE-SET,BankNL,国际银行',
      'RULE-SET,BankJP,国际银行',
    ],
  },
  {
    name: '异地组网',
    baseOption: selectBaseOption,
    directFirst: true,
    rejectLast: true,
    icon: `${iconBaseUrl}common/Tailscale.svg`,
    rules: [
      'RULE-SET,remote_mesh,异地组网',
    ],
  },
  {
    name: '远控工具',
    baseOption: selectBaseOption,
    directFirst: true,
    rejectLast: true,
    providers: {
  remote_tunnel: {
    ...ruleProviderCommonDomain,
    url: `${mgsBaseUrl}category-proxy-tunnels.mrs`,
    path: './ruleset/remote_tunnel.mrs',
  },
    },
    icon: `${iconBaseUrl}common/TeamViewer.svg`,
    rules: [
      'RULE-SET,remote_control,远控工具',
      'RULE-SET,remote_tunnel,远控工具',
    ],
  },
];

// ---节点过滤、重命名及验证---

/**
 * 零宽/不可见字符：部分机场会在节点名中逐字符插入这类字符（如 H\u200BK），会打断地区、倍率等正则匹配。
 *
 * 刻意排除三类「有语义」的字符，避免误伤：
 * - U+200C / U+200D（ZWNJ / ZWJ）：参与连字与 emoji 组合，删掉会改变字形；
 * - U+FE00–U+FE0F 及 U+E0100–U+E01EF（变体选择符）：控制 emoji 呈现方式。
 * 其余零宽/不可见字符不含任何语义，只用于干扰匹配，可安全忽略。
 */
const invisibleCharsRegex = /[\u00AD\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u115F\u1160\u3164\uFFA0]/g;

/**
 * 取节点名「可用于匹配」的形式：剥离零宽/不可见字符
 */
function toMatchableName(name) {
  return typeof name === 'string' ? name.replace(invisibleCharsRegex, '') : name;
}

/**
 * 节点匹配缓存，避免重复执行正则
 */
const regionMatchCache = new Map();
function getMatchedRegions(proxyName) {
  if (regionMatchCache.has(proxyName)) {
    return regionMatchCache.get(proxyName);
  }

  const matchableName = toMatchableName(proxyName);
  const regions = allRegionDefinitions.filter((region) => region.regex.test(matchableName));
  regionMatchCache.set(proxyName, regions);

  return regions;
}

/**
 * 标准化节点名称：补全地区国旗、折叠多余空格，并预缓存匹配结果
 */
const flagRegex = /[\u{1F1E6}-\u{1F1FF}]{2}/u;
function normalizeProxyName(proxy) {
  const originalName = proxy.name;
  const strippedName = toMatchableName(originalName);
  if (!strippedName.trim()) return proxy;

  const flag = strippedName.match(flagRegex)?.[0];

  const nameWithoutFlag = (flag ? strippedName.replace(flag, '') : strippedName).replace(/\s+/g, ' ').trim();

  const matchedRegions = getMatchedRegions(strippedName);

  const regionFlag = flag || matchedRegions.find((region) => region.flag)?.flag;

  // 国旗放在来源标记之后，保留可供地区分组使用的节点名前缀。
  const sourcePrefix = sourcePrefixes.find((prefix) => nameWithoutFlag.startsWith(prefix)) || '';
  const displayName = nameWithoutFlag.slice(sourcePrefix.length).trimStart();
  const normalizedName = regionFlag
    ? `${sourcePrefix}${regionFlag} ${displayName}`
    : nameWithoutFlag;

  if (normalizedName !== originalName) {
    regionMatchCache.set(normalizedName, matchedRegions);
  }

  return normalizedName === originalName ? proxy : { ...proxy, name: normalizedName };
}

/**
 * 修复 dialer-proxy 引用：目标被重命名则更新，被移除或不存在则删除引用
 */
function fixDialerProxy(proxy, renameMap, normalizedProxyNames) {
  const target = proxy['dialer-proxy'];
  if (!target) return proxy;

  if (renameMap.has(target)) {
    return { ...proxy, 'dialer-proxy': renameMap.get(target) };
  }

  if (normalizedProxyNames.has(target)) {
    return proxy;
  }

  const copy = { ...proxy };
  delete copy['dialer-proxy'];
  return copy;
}

/**
 * 读取代理 IP 版本偏好：仅其中一个开关开启时返回对应偏好，
 * 同时开启或同时关闭时返回 null（不应用任何偏好，节点保持原样）
 */
function getIpVersionPreference() {
  const ipv4PreferEnabled = ruleOptionsEnable.代理IPV4优先;
  const ipv6PreferEnabled = ruleOptionsEnable.代理IPV6优先;

  if (ipv4PreferEnabled && !ipv6PreferEnabled) return 'ipv4-prefer';
  if (ipv6PreferEnabled && !ipv4PreferEnabled) return 'ipv6-prefer';
  return null;
}

/**
 * 过滤并标准化节点：剔除内置/信息节点、按配置过滤、去重、修复 dialer-proxy 引用，空列表时抛错
 */
function filterAndNormalizeProxies(config) {
  regionMatchCache.clear();

  const filterLowRateProxiesEnabled = ruleOptionsEnable.过滤低倍率节点;
  const filterHighRateProxiesEnabled = ruleOptionsEnable.过滤高倍率节点;
  const filterNonRegionProxiesEnabled = ruleOptionsEnable.过滤非地区节点;

  const lowRateRegex = filterLowRateProxiesEnabled
    ? rateRegionDefinitions.find((r) => r.name === lowRateRegionName)?.regex
    : null;
  const highRateRegex = filterHighRateProxiesEnabled
    ? rateRegionDefinitions.find((r) => r.name === highRateRegionName)?.regex
    : null;

  const originalProxies = config.proxies || [];

  const filteredRawProxies = originalProxies.filter((proxy) => {
    const type = String(proxy.type ?? '').toLowerCase();
    if (type === 'direct' || type === 'reject' || type === 'rematch' || type === 'dns' || type === 'tailscale') return false;

    const matchableName = toMatchableName(proxy.name);

    if (lowRateRegex?.test(matchableName) || highRateRegex?.test(matchableName)) return false;

    if (!filterNonRegionProxiesEnabled) return true;

    const isRegionProxy = getMatchedRegions(proxy.name).some((region) => regionDefinitions.includes(region));

    return isRegionProxy || !excludeFilter.test(matchableName);
  });

  const renameMap = new Map();
  const normalizedProxies = [];
  const uniqueNames = new Set();

  for (const rawProxy of filteredRawProxies) {
    const normalized = normalizeProxyName(rawProxy);
    if (normalized.name !== rawProxy.name) {
      renameMap.set(rawProxy.name, normalized.name);
    }
    if (!uniqueNames.has(normalized.name)) {
      uniqueNames.add(normalized.name);
      normalizedProxies.push(normalized);
    }
  }

  const normalizedProxyNames = new Set(normalizedProxies.map((p) => p.name));

  const filteredProxies = normalizedProxies.map((proxy) => fixDialerProxy(proxy, renameMap, normalizedProxyNames));

  if (!filteredProxies.length) {
    throw new Error('配置文件中未找到任何代理节点，请使用机场提供的配置文件进行覆写');
  }

  const ipVersionPreference = getIpVersionPreference();
  if (ipVersionPreference) {
    return filteredProxies.map((proxy) =>
      proxy['ip-version'] === ipVersionPreference ? proxy : { ...proxy, 'ip-version': ipVersionPreference },
    );
  }

  return filteredProxies;
}

// ---构建地区组和倍率组---

/**
 * 构建地区策略组，可附带自动选择组
 */
function createRegionGroup(name, icon, proxies, lowAutoProxies = null, sourceAutoPools = [], isGeographicRegion = false) {
  const generateSourceAutoEnabled = ruleOptionsEnable.生成地区自动选择组;
  const generateSmartSelectEnabled = ruleOptionsEnable.生成地区智能选择组 && isGeographicRegion;
  const hideManualSelectGroupEnabled = ruleOptionsEnable.隐藏地区手动选择组;
  const hideLowRateGroupEnabled = ruleOptionsEnable.隐藏低倍率节点组;

  const sourceAutoNames = sourceAutoPools.flatMap(({ prefix, lowProxies }) => [
    ...(generateSourceAutoEnabled ? [`${prefix}${name}-Auto`] : []),
    ...(lowProxies.length > 0 ? [`${prefix}${name}-LowAuto`] : []),
  ]);

  const smartName = `${name}-Smart`;

  const groups = [
    {
      ...selectBaseOption,
      name,
      icon,
      proxies: [...(generateSmartSelectEnabled ? [smartName] : []), ...proxies, ...sourceAutoNames],
      hidden: hideManualSelectGroupEnabled || (name === lowRateRegionName && hideLowRateGroupEnabled),
    },
  ];

  if (generateSmartSelectEnabled) {
    groups.push({
      ...smartBaseOption,
      name: smartName,
      proxies,
    });
  }

  for (const { prefix, proxies: sourceProxies, lowProxies } of sourceAutoPools) {
    if (generateSourceAutoEnabled) {
      groups.push({
        ...urlTestBaseOption,
        name: `${prefix}${name}-Auto`,
        proxies: sourceProxies,
      });
    }
    if (lowProxies.length > 0) {
      groups.push({
        ...urlTestBaseOption,
        name: `${prefix}${name}-LowAuto`,
        icon: `${iconBaseUrl}common/Available(1).svg`,
        proxies: lowProxies,
      });
    }
  }

  return groups;
}

/**
 * 将节点按地区/倍率归类，构建地区策略组、倍率策略组与“其他节点”组
 */
function buildRegionGroups(filteredProxies, customProxies) {
  const generateRateGroupEnabled = ruleOptionsEnable.生成高低倍率组;
  const generateHomeGroupEnabled = ruleOptionsEnable.生成家宽节点组;

  const groupDefinitions = allRegionDefinitions.map((region) => ({ name: region.name, region }));
  const regionGroups = Object.fromEntries(groupDefinitions.map(({ name }) => [name, []]));
  // 来源×地区分桶：仅用于生成按来源拆分的隐藏 auto / low-auto，地区组本身保持汇总
  const sourceRegionGroups = Object.fromEntries(
    sourcePrefixes.map((prefix) => [prefix, Object.fromEntries(allRegionDefinitions.map((r) => [r.name, []]))]),
  );
  const otherProxies = [];

  for (const proxy of [...filteredProxies, ...customProxies]) {
    const matchedRegions = getMatchedRegions(proxy.name);
    const isRegionProxy = matchedRegions.some((region) => regionDefinitions.includes(region));

    const sourcePrefix = sourcePrefixes.find((prefix) => proxy.name.startsWith(prefix));
    for (const region of matchedRegions) {
      regionGroups[region.name].push(proxy.name);
      if (region.splitBySource && sourcePrefix) {
        sourceRegionGroups[sourcePrefix][region.name].push(proxy.name);
      }
    }

    if (!isRegionProxy) {
      otherProxies.push(proxy.name);
    }
  }

  // 低倍率节点池：节点归类阶段已按全部定义填充，不受“生成高低倍率组”开关影响
  const lowRateNames = new Set(regionGroups[lowRateRegionName]);

  const generatedRegionGroups = groupDefinitions
    .filter(
      ({ name, region }) =>
        regionGroups[name].length > 0 &&
        (generateRateGroupEnabled || !rateRegionDefinitions.includes(region)) &&
        (generateHomeGroupEnabled || !homeRegionDefinitions.includes(region)),
    )
    .flatMap(({ name, region }) => {
      const proxies = regionGroups[name];
      // 仅地理地区生成 low-auto，且只从当前地区组的节点中挑选
      const lowAutoProxies = regionDefinitions.includes(region)
        ? proxies.filter((proxyName) => lowRateNames.has(proxyName))
        : null;
      const sourceAutoPools = region.splitBySource
        ? sourcePrefixes
            .map((prefix) => {
              const pool = sourceRegionGroups[prefix][name];
              return {
                prefix,
                proxies: pool,
                lowProxies: pool.filter((proxyName) => lowRateNames.has(proxyName)),
              };
            })
            .filter(({ proxies: pool }) => pool.length > 0)
        : [];
      return createRegionGroup(name, region.icon, proxies, lowAutoProxies, sourceAutoPools, regionDefinitions.includes(region));
    });

  if (otherProxies.length > 0) {
    generatedRegionGroups.push(...createRegionGroup('OTHER', `${iconBaseUrl}common/Global.svg`, otherProxies));
  }

  return generatedRegionGroups;
}

// ---构建自定义节点组---

/**
 * 处理自定义节点：标准化名称、与订阅节点重名时添加“自建-”前缀、内部去重，
 * 并构建“自建节点”策略组。
 * 自定义节点不参与订阅节点过滤，也不参与 hosts 改写及 DNS 域名处理。
 */
function buildCustomizeGroups(filteredProxies, customizeList = customizeProxies) {
  const chainEnabled = ruleOptionsEnable.链式代理;

  if (!customizeList.length) {
    if (chainEnabled) {
      throw new Error('启用失败，请在脚本中添加自定义节点后尝试');
    }
    return { customProxies: [], customProxyNames: [], customGroup: null };
  }

  const usedNames = new Set(filteredProxies.map((p) => p.name));
  const customPrefix = '自建-';
  const customProxies = [];

  for (const proxy of customizeList) {
    const normalized = normalizeProxyName(proxy);
    let name = normalized.name;
    while (usedNames.has(name)) {
      name = normalizeProxyName({ name: `${customPrefix}${name}` }).name.replace(`${customPrefix} `, customPrefix);
    }
    usedNames.add(name);

    let customProxy = name === normalized.name ? normalized : { ...normalized, name };
    if (chainEnabled && customProxy['dialer-proxy'] !== dialerProxyName) {
      customProxy = { ...customProxy, 'dialer-proxy': dialerProxyName };
    }
    customProxies.push(customProxy);
  }

  const customProxyNames = customProxies.map((p) => p.name);

  const customGroup = {
    ...selectBaseOption,
    name: chainEnabled ? '链式落地' : '自建节点',
    proxies: customProxyNames,
    icon: `${iconBaseUrl}Server.svg`,
  };

  return {
    customProxies,
    customProxyNames,
    customGroup,
  };
}

// ---构建基础策略组和分流策略组---

/**
 * 构建基础/分流策略组/部分节点组、GLOBAL 组与规则集，并汇总分流规则
 */
function buildFunctionalGroups(filteredProxies, generatedRegionGroups, customizeInfo) {
  const addAllNodesToServiceGroupsEnabled = ruleOptionsEnable.分流组添加所有节点;
  const chainEnabled = ruleOptionsEnable.链式代理;
  const hideManualSelectGroupEnabled = ruleOptionsEnable.隐藏地区手动选择组;

  const functionalGroups = [];
  const functionalRules = [];
  const functionalIpRules = [];
  const priorityRules = [];
  const earlyRules = [];
  const finalRuleProviders = { ...baseRuleProviders };

  const { customProxyNames = [], customGroup = null } = customizeInfo || {};
  const filteredProxyNames = filteredProxies.map((p) => p.name);
  const allProxiesNames = [...filteredProxyNames, ...customProxyNames];
  const groupNamesOfSelect = generatedRegionGroups.filter((g) => g.type === 'select').map((g) => g.name);
  // 来源 auto/low-auto（url-test）也纳入业务组候选，便于单个业务组固定走某地区某订阅的测速组
  const sourceAutoGroupNames = generatedRegionGroups
    .filter((g) => g.type === 'url-test' && sourcePrefixes.some((prefix) => g.name.startsWith(prefix)))
    .map((g) => g.name);
  const baseGroupNames = baseGroups.filter((g) => ruleOptionsEnable[g.name]).map((g) => g.name);
  const customGroupNames = customGroup ? [customGroup.name] : [];

  const chainGroup =
    chainEnabled && customGroup
      ? {
          ...selectBaseOption,
          name: dialerProxyName,
          proxies: filteredProxyNames,
          icon: `${iconBaseUrl}common/Global.svg`,
        }
      : null;

  functionalGroups.push({
    ...selectBaseOption,
    name: '默认代理',
    proxies: [...groupNamesOfSelect, ...sourceAutoGroupNames, ...baseGroupNames, ...customGroupNames],
    icon: `${iconBaseUrl}common/Proxy.svg`,
  });

  for (const svc of serviceConfigs) {
    if (!svc.alwaysOn && !ruleOptionsEnable[svc.name]) continue;

    (svc.priority ? priorityRules : functionalRules).push(...(svc.rules || []));
    earlyRules.push(...(svc.earlyRules || []));
    functionalIpRules.push(...(svc.ipRules || []));
    Object.assign(finalRuleProviders, svc.providers || {});
  }

  // 广告白名单 + 抢占修复：按目标组启用状态门控，避免默认态组关闭时产生悬空引用。
  // 必须位于 priorityRules（在 prefixRules 之前），否则无法抢占 CN 直连 / 广告拦截。
  const adWhitelistRules = [];
  if (ruleOptionsEnable['Streaming']) {
    adWhitelistRules.push(
      'DOMAIN,heads-ak.spotify.com.edgesuite.net,Streaming',
      'DOMAIN,heads-fa.spotify.com,Streaming',
    );
  }
  if (ruleOptionsEnable['TikTok']) {
    adWhitelistRules.push(
      'DOMAIN,analytics.tiktok.com,TikTok',
      'DOMAIN,business-api.tiktok.com,TikTok',
    );
  }
  const preemptionRules = [];
  // Google 为 alwaysOn 组，无条件加入；抢在 prefixRules 的 cn 之前，避免裸 cn 后缀截胡谷歌商店域名
  preemptionRules.push('DOMAIN,services.googleapis.cn,Google');
  if (ruleOptionsEnable['港新金融']) {
    preemptionRules.push(
      'DOMAIN-SUFFIX,itigergrowth.com,港新金融',
      'DOMAIN-SUFFIX,itigergrowtha.com,港新金融',
    );
  }
  if (ruleOptionsEnable['Crypto']) {
    preemptionRules.push('DOMAIN,bybit-exchange.github.io,Crypto');
  }
  priorityRules.unshift(...adWhitelistRules, ...preemptionRules);

  const cnDirectGroup = {
    ...selectBaseOption,
    name: 'CN 直连',
    proxies: directProxies.map((p) => p.name),
    icon: `${iconBaseUrl}common/CN.svg`,
  };

  const fallbackGroup = {
    ...selectBaseOption,
    name: '漏网之鱼',
    proxies: ['默认代理', ...customGroupNames, ...baseGroupNames, ...groupNamesOfSelect, ...sourceAutoGroupNames],
    icon: `${iconBaseUrl}common/Stack.svg`,
  };

  for (const svc of serviceConfigs) {
    if (!svc.alwaysOn && !ruleOptionsEnable[svc.name]) continue;

    const rejectPrefix = svc.rejectFirst ? ['REJECT'] : [];
    const rejectLastPrefix = svc.rejectLast ? ['REJECT'] : [];
    const passPrefix = svc.passFirst ? ['PASS'] : [];
    const groupProxies = svc.includeAll
      ? [...rejectPrefix, ...allProxiesNames]
      : svc.reject
        ? ['REJECT', 'REJECT-DROP', 'PASS', 'DIRECT']
        : [
            ...passPrefix,
            ...rejectPrefix,
            ...(svc.directFirst ? ['CN 直连'] : []),
            ...(svc.passAfterDirect ? ['PASS'] : []),
            '默认代理',
            ...(svc.passAfterDefault ? ['PASS'] : []),
            ...customGroupNames,
            ...baseGroupNames,
            ...groupNamesOfSelect,
            ...sourceAutoGroupNames,
            ...(addAllNodesToServiceGroupsEnabled ? allProxiesNames : []),
            ...(svc.direct && !svc.directFirst ? ['CN 直连'] : []),
            ...rejectLastPrefix,
          ];

    const selected = groupProxies.includes(svc.defaultSelected) ? svc.defaultSelected : undefined;

    functionalGroups.push({
      ...svc.baseOption,
      name: svc.name,
      ...(svc.icon && { icon: svc.icon }),
      proxies: groupProxies,
      ...(selected !== undefined && { 'default-selected': selected }),
    });
  }

  // CN 直连被 13 条规则和 11 个业务组引用，必须无条件加入，不能挂在 FCM 开关下。
  functionalGroups.push(cnDirectGroup);
  functionalGroups.push(fallbackGroup);

  const globalGroup = {
    ...selectBaseOption,
    name: 'GLOBAL',
    proxies: [
      ...functionalGroups.map((g) => g.name),
      ...customGroupNames,
      ...(chainGroup ? [chainGroup.name] : []),
      ...generatedRegionGroups.filter((g) => !g.name.endsWith('-LowAuto')).map((g) => g.name),
    ],
    icon: `${iconBaseUrl}common/Global.svg`,
  };

  return {
    globalGroup,
    functionalGroups,
    functionalRules,
    functionalIpRules,
    priorityRules,
    earlyRules,
    finalRuleProviders,
    chainGroup,
  };
}

// ---dns和hosts相关处理---

// 常见的公共 DNS，用于过滤订阅中的公共 DNS
const commonDnsList = [
  // ==================== 国内 ====================

  // 阿里 AliDNS（阿里云）
  '223.5.5.5',
  '223.6.6.6',
  '2400:3200::1',
  '2400:3200:baba::1',
  'alidns',

  // 腾讯 DNSPod（腾讯云）
  '119.29.29.29',
  '119.28.28.28',
  '182.254.116.116',
  '182.254.118.118',
  '1.12.12.12',
  '120.53.53.53',
  '2402:4e00::',
  '2402:4e00:1::',
  'doh.pub',
  'dot.pub',
  'dns.pub',
  'dnspod',

  // 114DNS（南京信风）
  '114.114.114.114',
  '114.114.115.115',
  '114.114.114.119',
  '114.114.115.119',
  '114.114.114.110',
  '114.114.115.110',

  // 百度 BaiduDNS
  '180.76.76.76',
  '2400:da00::6666',
  'dns.baidu',

  // CNNIC SDNS（中国互联网络信息中心）
  '1.2.4.8',
  '210.2.4.8',
  '2001:dc7:1000::1',
  'cnnic',

  // 360 安全 DNS
  '101.226.4.6',
  '218.30.118.6',
  '123.125.81.6',
  '140.207.198.6',
  '2400:8800:1::6',
  '2400:8800:2::6',
  'doh.360',
  'dot.360',
  'dns.360',

  // 火山引擎（字节跳动）
  '180.184.1.1',
  '180.184.2.2',

  // OneDNS（微步在线，拦截版/纯净版/家庭版）
  '117.50.11.11',
  '117.50.22.22',
  '52.80.66.66',
  '117.50.10.10',
  '52.80.52.52',
  '117.50.60.30',
  '52.80.60.30',
  '2400:7fc0:849e:200::4',
  '2404:c2c0:85d8:901::4',
  '2400:7fc0:849e:200::8',
  '2404:c2c0:85d8:901::8',
  'onedns.net',

  // 清华大学 TUNA
  '101.6.6.6',
  '2001:da8::666',

  // 下一代互联网国家工程中心（IPv6 公共 DNS）
  '240c::6666',
  '240c::6644',

  // 中国科学技术大学（教育网防污染）
  '202.141.162.123',
  '202.141.178.13',

  // Quad101（TWNIC，中国台湾）
  '101.101.101.101',
  '101.102.103.104',
  '2001:de4::101',
  '2001:de4::102',
  'quad101',
  'twnic',

  // ==================== 国外 ====================

  // Cloudflare
  '1.1.1.1',
  '1.0.0.1',
  '1.1.1.2',
  '1.0.0.2',
  '1.1.1.3',
  '1.0.0.3',
  '2606:4700:4700::1111',
  '2606:4700:4700::1001',
  '2606:4700:4700::1112',
  '2606:4700:4700::1002',
  '2606:4700:4700::1113',
  '2606:4700:4700::1003',
  'dns.cloudflare',
  'cloudflare-dns',
  'one.one.one.one',

  // Google Public DNS
  '8.8.8.8',
  '8.8.4.4',
  '2001:4860:4860::8888',
  '2001:4860:4860::8844',
  '2001:4860:4860::6464',
  '2001:4860:4860::64',
  'dns.google',

  // Quad9（推荐 Secure / Secured / Unsecured / ECS）
  '9.9.9.9',
  '9.9.9.10',
  '9.9.9.11',
  '149.112.112.9',
  '149.112.112.10',
  '149.112.112.11',
  '149.112.112.112',
  '2620:fe::fe',
  '2620:fe::9',
  '2620:fe::10',
  '2620:fe::11',
  'quad9',

  // Cisco OpenDNS（含 FamilyShield/DoH）
  '208.67.222.222',
  '208.67.220.220',
  '208.67.222.123',
  '208.67.220.123',
  '146.112.41.2',
  '146.112.41.3',
  '146.112.41.4',
  '146.112.41.5',
  '2620:119:35::35',
  '2620:119:53::53',
  '2620:119:35::123',
  '2620:119:53::123',
  '2620:119:fc::2',
  '2620:119:fc::3',
  '2620:119:fc::4',
  '2620:119:fc::5',
  '2620:0:ccc::2',
  '2620:0:ccd::2',
  'opendns',

  // AdGuard DNS（含家庭版/无过滤版）
  '94.140.14.14',
  '94.140.15.15',
  '94.140.14.15',
  '94.140.15.16',
  '94.140.14.140',
  '94.140.14.141',
  '2a10:50c0::ad1:ff',
  '2a10:50c0::ad2:ff',
  '2a10:50c0::bad1:ff',
  '2a10:50c0::bad2:ff',
  '2a10:50c0::1:ff',
  '2a10:50c0::2:ff',
  'adguard',

  // Control D（免费解析 0-5 档 + DoH/DoT 引导端点）
  '76.76.2.0',
  '76.76.2.1',
  '76.76.2.2',
  '76.76.2.3',
  '76.76.2.4',
  '76.76.2.5',
  '76.76.2.11',
  '76.76.10.0',
  '76.76.10.1',
  '76.76.10.2',
  '76.76.10.3',
  '76.76.10.4',
  '76.76.10.5',
  '76.76.10.11',
  '76.76.19.19',
  '76.223.122.150',
  '2606:1a40::',
  '2606:1a40::1',
  '2606:1a40::2',
  '2606:1a40::3',
  '2606:1a40::4',
  '2606:1a40::5',
  '2606:1a40::11',
  '2606:1a40:1::',
  '2606:1a40:1::1',
  '2606:1a40:1::2',
  '2606:1a40:1::3',
  '2606:1a40:1::4',
  '2606:1a40:1::5',
  '2606:1a40:1::11',
  'controld',

  // CleanBrowsing（安全/家庭/成人版 IPv6）
  '185.228.168.9',
  '185.228.169.9',
  '185.228.168.10',
  '185.228.169.11',
  '185.228.168.168',
  '185.228.169.168',
  '2a0d:2a00:1::',
  '2a0d:2a00:1::1',
  '2a0d:2a00:1::2',
  '2a0d:2a00:2::',
  '2a0d:2a00:2::1',
  '2a0d:2a00:2::2',
  'cleanbrowsing',

  // Yandex DNS（Basic/Safe/Family）
  '77.88.8.8',
  '77.88.8.1',
  '77.88.8.88',
  '77.88.8.2',
  '77.88.8.7',
  '77.88.8.3',
  '2a02:6b8::feed:0ff',
  '2a02:6b8:0:1::feed:0ff',
  '2a02:6b8::feed:bad',
  '2a02:6b8:0:1::feed:bad',
  '2a02:6b8::feed:a11',
  '2a02:6b8:0:1::feed:a11',
  'yandex',

  // Neustar UltraDNS
  '156.154.70.1',
  '156.154.71.1',
  '156.154.70.2',
  '156.154.71.2',
  '2610:a1:1018::1',
  '2610:a1:1019::1',

  // Mullvad DNS（无过滤/广告/base/extended/family/all，公共服务已于 2026-11 关停，保留历史条目）
  '194.242.2.2',
  '194.242.2.3',
  '194.242.2.4',
  '194.242.2.5',
  '194.242.2.6',
  '194.242.2.9',
  '2a07:e340::2',
  '2a07:e340::3',
  '2a07:e340::4',
  '2a07:e340::5',
  '2a07:e340::6',
  '2a07:e340::9',
  'mullvad',

  // Hurricane Electric
  '74.82.42.42',
  '2001:470:20::2',
  'ordns.he.net',

  // DNS.SB
  '185.222.222.222',
  '45.11.45.11',
  '2a09::',
  '2a11::',
  'dns.sb',
  'doh.sb',

  // Level3 / Lumen
  '4.2.2.1',
  '4.2.2.2',
  '4.2.2.3',
  '4.2.2.4',
  '4.2.2.5',
  '4.2.2.6',

  // Comodo Secure DNS
  '8.26.56.26',
  '8.20.247.20',
  'comodo',

  // Neustar UltraDNS（原 Verisign Public DNS，2020-12 转让至 Neustar）
  '64.6.64.6',
  '64.6.65.6',

  // Oracle OCI Recursive DNS（原 Dyn）
  '216.146.35.35',
  '216.146.36.36',

  // NextDNS
  'nextdns',

  // Apple
  'dns.apple',
];

// 国内外 DNS 定义
const chinaDNS = ['119.29.29.29#DIRECT', '119.28.28.28#DIRECT'];
const foreignDNS = ['1.1.1.1#默认代理', 'https://dns.google/dns-query#默认代理'];
const defaultDNS = ['119.29.29.29#DIRECT', 'https://1.12.12.12/dns-query#DIRECT'];
const proxyServerDNS = ['114.114.114.114#DIRECT', '119.28.28.28#DIRECT', 'https://doh.pub/dns-query#DIRECT'];

/**
 * hosts 匹配优先级：精确 > +. > . > *（同级按出现顺序）
 */
function hostSpecificity(pattern) {
  if (pattern.startsWith('+.')) return 2;
  if (pattern.startsWith('.')) return 1;
  if (pattern.includes('*')) return 0;
  return 3;
}

/**
 * 判断域名规则（精确/通配）是否匹配节点域名集合，忽略大小写
 */
function matchDomainPattern(pattern, domains) {
  pattern = pattern.toLowerCase();

  // 精确匹配
  if (!pattern.includes('*') && !pattern.startsWith('+.') && !pattern.startsWith('.')) {
    return typeof domains === 'string'
      ? domains.toLowerCase() === pattern
      : [...domains].some((d) => d.toLowerCase() === pattern);
  }

  const domainList = typeof domains === 'string' ? [domains.toLowerCase()] : [...domains].map((d) => d.toLowerCase());

  // +.example.com
  if (pattern.startsWith('+.')) {
    const suffix = pattern.slice(2);
    return domainList.some((domain) => domain === suffix || domain.endsWith(`.${suffix}`));
  }

  // .example.com
  if (pattern.startsWith('.')) {
    const suffix = pattern.slice(1);
    return domainList.some((domain) => domain !== suffix && domain.endsWith(`.${suffix}`));
  }

  // *.example.com、example.*.com 等
  const patternParts = pattern.split('.');
  return domainList.some((domain) => {
    const domainParts = domain.split('.');
    return (
      patternParts.length === domainParts.length &&
      patternParts.every((part, index) => part === '*' || part === domainParts[index])
    );
  });
}

/**
 * 预编译节点域名集合，返回「规则模式 → 是否命中」的匹配函数。
 * 精确 / `+.` / `.` 三类模式查预建集合；通配模式按「段数 + 通配位之后的固定后缀」分组后逐段比对，
 * 避免每个模式都遍历一遍整个域名集合（节点多时由 O(模式 × 域名) 降为近似 O(模式)）
 */
function createDomainMatcher(domains) {
  const exact = new Set();
  const suffixes = new Set();
  const properSuffixes = new Set();
  const splitDomains = [];

  for (const raw of domains) {
    const domain = raw.toLowerCase();
    if (exact.has(domain)) continue;
    exact.add(domain);
    const parts = domain.split('.');
    splitDomains.push(parts);
    suffixes.add(domain);
    for (let i = 1; i < parts.length; i++) {
      const suffix = parts.slice(i).join('.');
      suffixes.add(suffix);
      properSuffixes.add(suffix);
    }
  }

  let wildcardIndex = null;
  const candidatesOf = (key) => {
    if (!wildcardIndex) {
      wildcardIndex = new Map();
      for (const parts of splitDomains) {
        for (let i = 0; i <= parts.length; i++) {
          const indexKey = `${parts.length}:${parts.slice(i).join('.')}`;
          const list = wildcardIndex.get(indexKey);
          if (list) list.push(parts);
          else wildcardIndex.set(indexKey, [parts]);
        }
      }
    }
    return wildcardIndex.get(key) || [];
  };

  return (rawPattern) => {
    const pattern = String(rawPattern).toLowerCase();
    if (pattern.startsWith('+.')) return suffixes.has(pattern.slice(2));
    if (pattern.startsWith('.')) return properSuffixes.has(pattern.slice(1));
    if (!pattern.includes('*')) return exact.has(pattern);

    const patternParts = pattern.split('.');
    const key = `${patternParts.length}:${patternParts.slice(patternParts.lastIndexOf('*') + 1).join('.')}`;
    return candidatesOf(key).some((parts) =>
      patternParts.every((part, index) => part === '*' || part === parts[index]),
    );
  };
}

/**
 * 预编译 hosts 条目，返回「域名 → 命中条目」的查找函数。
 * 精确 / `+.` / `.` 三类按模式建索引，通配模式保底逐个比对；
 * 同类型命中时取 hosts 中靠前者，与「按优先级排序后线性查找」的结果保持一致。
 * 入参需已按 hostSpecificity 降序排列（同一键只保留最先出现的一条）
 */
function createHostFinder(hostEntries) {
  const exact = new Map();
  const plus = new Map();
  const dot = new Map();
  const wildcards = [];

  hostEntries.forEach((entry, index) => {
    const pattern = entry[0].toLowerCase();
    const level = hostSpecificity(pattern);
    if (level === 0) {
      wildcards.push(entry);
      return;
    }
    const [map, key] =
      level === 3 ? [exact, pattern] : level === 2 ? [plus, pattern.slice(2)] : [dot, pattern.slice(1)];
    if (!map.has(key)) map.set(key, { entry, index });
  });

  const firstOf = (map, keys) => {
    let found = null;
    for (const key of keys) {
      const item = map.get(key);
      if (item && (!found || item.index < found.index)) found = item;
    }
    return found?.entry;
  };

  return (domain) => {
    const exactEntry = exact.get(domain)?.entry;
    if (exactEntry) return exactEntry;

    const parts = domain.split('.');
    const suffixes = parts.map((_, i) => parts.slice(i).join('.'));
    return (
      firstOf(plus, suffixes) ??
      firstOf(dot, suffixes.slice(1)) ??
      wildcards.find(([pattern]) => matchDomainPattern(pattern, domain))
    );
  };
}

/**
 * 根据订阅 hosts 映射改写节点 server，改写后无需再复制 hosts 进新配置。
 * 支持链式映射（如 a: b、b: c 时节点 a 改写为 c）；
 * 回环映射（a: b、b: a）由内核校验拒绝，此处仅以已访问集合防御性终止
 */
function applyHostsToProxies(proxies, hosts) {
  if (!hosts || typeof hosts !== 'object') return proxies;

  const hostEntries = Object.entries(hosts)
    .filter(
      ([, value]) => (typeof value === 'string' && value.length > 0) || (Array.isArray(value) && value.length > 0),
    )
    .sort((a, b) => hostSpecificity(b[0]) - hostSpecificity(a[0]));

  if (hostEntries.length === 0) return proxies;

  const targetOf = (value) => {
    if (Array.isArray(value)) value = value.find((v) => typeof v === 'string' && v.length > 0);
    return typeof value === 'string' && value.length > 0 ? value : null;
  };

  const findHost = createHostFinder(hostEntries);
  const resolveCache = new Map();
  const resolve = (server) => {
    const cached = resolveCache.get(server);
    if (cached !== undefined) return cached;

    const seen = new Set();
    let current = server.toLowerCase();
    let result = server;
    while (!seen.has(current)) {
      seen.add(current);
      const entry = findHost(current);
      const target = entry && targetOf(entry[1]);
      if (!target) break;
      result = target;
      current = target.toLowerCase();
    }
    resolveCache.set(server, result);
    return result;
  };

  return proxies.map((proxy) => {
    if (typeof proxy.server !== 'string') return proxy;
    const server = resolve(proxy.server);
    return server === proxy.server ? proxy : { ...proxy, server };
  });
}

/**
 * 剥离 DNS 地址的 # 策略组后缀；
 * 参数包含 direct 或 直连 时，强制改为 #DIRECT
 */
function stripDnsSuffix(dns) {
  const str = String(dns);
  const hashIndex = str.indexOf('#');
  if (hashIndex === -1) return str;

  const prefix = str.slice(0, hashIndex).trim();
  if (prefix.length === 0) return '';

  const suffix = str
    .slice(hashIndex + 1)
    .toLowerCase()
    .trim();

  if (suffix.includes('direct') || suffix.includes('直连')) return prefix + '#DIRECT';

  return prefix;
}

/**
 * 判断节点 server 是否为 IP 地址（IPv4 / IPv6），用于从节点域名集合中排除 IP 类型的 server。
 * 严格校验：IPv4 每段 0-255 且不允许前导零；IPv6 支持压缩写法、方括号、zone id 与内嵌 IPv4。
 */
function isIpAddress(server) {
  if (typeof server !== 'string') return false;
  const value = server.trim();
  if (value.length === 0) return false;

  const isIPv4 = (str) => {
    const octets = str.split('.');
    return octets.length === 4 && octets.every((octet) => /^(?:0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255);
  };

  if (isIPv4(value)) return true;

  let candidate = value;
  if (candidate.startsWith('[') && candidate.endsWith(']')) {
    candidate = candidate.slice(1, -1);
  }
  const zoneIndex = candidate.indexOf('%');
  if (zoneIndex !== -1) {
    const zone = candidate.slice(zoneIndex + 1);
    if (zone.length === 0 || /[\s%]/.test(zone)) return false;
    candidate = candidate.slice(0, zoneIndex);
  }
  if (!candidate.includes(':')) return false;

  const sections = candidate.split('::');
  if (sections.length > 2) return false;

  const countGroups = (section, allowIPv4Tail) => {
    if (section.length === 0) return 0;

    const tokens = section.split(':');
    let groups = 0;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (i === tokens.length - 1 && allowIPv4Tail && token.includes('.')) {
        if (!isIPv4(token)) return null;
        groups += 2;
      } else if (/^[0-9a-fA-F]{1,4}$/.test(token)) {
        groups += 1;
      } else {
        return null;
      }
    }

    return groups;
  };

  if (sections.length === 2) {
    const headGroups = countGroups(sections[0], false);
    const tailGroups = countGroups(sections[1], true);
    return headGroups !== null && tailGroups !== null && headGroups + tailGroups <= 7;
  }

  return countGroups(candidate, true) === 8;
}

/**
 * 简化节点域名策略：将相同 DNS 的节点域名按后缀归类，至少三段的域名可合并为 . 后缀形式
 */
function simplifyDomainPolicy(policy) {
  const groups = new Map();

  for (const [domain, dns] of Object.entries(policy)) {
    const dnsKey = JSON.stringify(Array.isArray(dns) ? [...dns].sort() : dns);

    if (domain.startsWith('+.') || domain.startsWith('.') || domain.includes('*')) {
      groups.set(`keep:${domain}`, [{ domain, dns, dnsKey }]);
      continue;
    }

    const parts = domain.split('.');

    if (parts.length < 3) {
      groups.set(`keep:${domain}`, [{ domain, dns, dnsKey }]);
      continue;
    }

    const suffix = parts.slice(-2).join('.');

    if (!groups.has(suffix)) {
      groups.set(suffix, []);
    }

    groups.get(suffix).push({ domain, dns, dnsKey });
  }

  const result = {};

  for (const [suffix, domains] of groups) {
    const firstDnsKey = domains[0].dnsKey;
    const sameDns = domains.every(({ dnsKey }) => dnsKey === firstDnsKey);

    if (domains.length >= 2 && sameDns) {
      result[`.${suffix}`] = domains[0].dns;
    } else {
      for (const { domain, dns } of domains) {
        result[domain] = dns;
      }
    }
  }

  return result;
}

/**
 * IPv6 地址归一化：展开压缩写法、统一小写，便于等价比较（如 2A09:: 与 2a09:0:0:0:0:0:0:0）；
 * 非 IPv6 或非法写法原样返回
 */
function canonicalIp(ip) {
  if (typeof ip !== 'string' || !ip.includes(':')) return ip;

  const halves = ip.trim().toLowerCase().split('::');
  if (halves.length > 2) return ip;

  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return ip;

  const groups = [...head, ...Array(halves.length === 2 ? fill : 0).fill('0'), ...tail];
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return ip;

  const parts = groups.map((group) => parseInt(group, 16).toString(16));
  let bestStart = -1;
  let bestLength = 1;
  for (let i = 0; i < 8; ) {
    if (parts[i] !== '0') {
      i++;
      continue;
    }
    let end = i;
    while (end < 8 && parts[end] === '0') end++;
    if (end - i > bestLength) {
      bestStart = i;
      bestLength = end - i;
    }
    i = end;
  }

  if (bestStart < 0) return parts.join(':');
  return `${parts.slice(0, bestStart).join(':')}::${parts.slice(bestStart + bestLength).join(':')}`;
}

// 公共 DNS 名单拆成「IP 集合 + 域名关键字」：IP 精确比对（IPv6 归一化后），域名只匹配 host 部分
const commonDnsIps = new Set(commonDnsList.filter((dns) => isIpAddress(dns)).map((dns) => canonicalIp(dns)));
const commonDnsKeywords = commonDnsList.filter((dns) => !isIpAddress(dns));

/**
 * 统一 DNS 列表写法：数组原样、单值包成数组、空值忽略，并剔除空白项
 */
function normalizeDnsList(dnsValue) {
  return (Array.isArray(dnsValue) ? dnsValue : dnsValue === undefined || dnsValue === null ? [] : [dnsValue])
    .map((dns) => String(dns ?? '').trim())
    .filter((dns) => dns.length > 0);
}

/**
 * 收集节点中的域名 server（排除 IP），统一小写去重
 */
function collectProxyDomains(proxies) {
  return new Set(
    proxies
      .filter((proxy) => typeof proxy.server === 'string')
      .map((proxy) => proxy.server.toLowerCase())
      .filter((server) => !isIpAddress(server)),
  );
}

/**
 * 解析 DNS 地址的 host 与端口，兼容 scheme / userinfo / 方括号 IPv6 / 端口 / 路径 / 查询，
 * 并忽略 #策略组后缀；未写端口时统一按 53 处理
 */
function parseDnsAddress(dns) {
  const value = String(dns ?? '')
    .trim()
    .toLowerCase()
    .split('#', 1)[0]
    .trim();
  if (value.length === 0) return { host: '', port: '' };

  const schemeMatch = value.match(/^([a-z][a-z0-9+.-]*):\/\//);

  let rest = (schemeMatch ? value.slice(schemeMatch[0].length) : value).split(/[/?]/, 1)[0];
  rest = rest.slice(rest.lastIndexOf('@') + 1);
  if (rest.length === 0) return { host: '', port: '' };

  const bracketed = rest.match(/^\[([^\]]*)\](?::(\d+))?$/);
  if (bracketed) return { host: canonicalIp(bracketed[1]), port: bracketed[2] || '53' };

  if (rest.indexOf(':') === rest.lastIndexOf(':')) {
    const [host, port] = rest.split(':');
    return { host: canonicalIp(host), port: port || '53' };
  }

  return { host: canonicalIp(rest), port: '53' };
}

/**
 * 解析 listen 值（如 127.0.0.1:7874、[::1]:7874），返回归一化后的 { host, port }
 */
function parseListenValue(listenValue) {
  if (typeof listenValue !== 'string') return { host: '', port: '' };

  const value = listenValue.trim().toLowerCase();
  if (value.length === 0) return { host: '', port: '' };

  const match = value.match(/^(?:\[([^\]]*)\]|([^:\]]*))(?::(\d+))?$/);
  if (!match) return { host: '', port: '' };

  return { host: canonicalIp((match[1] ?? match[2] ?? '').trim()), port: match[3] ?? '' };
}

/**
 * 严格判断 host 是否为回环地址（对齐 Mihomo netip.IsLoopback）：
 * localhost、127.0.0.0/8、::1、IPv4 映射回环 ::ffff:127.x.x.x / ::ffff:7fxx:yyyy，兼容 zone id
 */
function isLoopbackHost(host) {
  if (typeof host !== 'string') return false;
  const value = host.trim().toLowerCase().split('%', 1)[0];
  if (value === 'localhost') return true;

  const isIpv4 = (str) => {
    const octets = str.split('.');
    return octets.length === 4 && octets.every((octet) => /^(?:0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255);
  };
  if (isIpv4(value)) return value.startsWith('127.');
  if (!value.includes(':')) return false;

  const halves = value.split('::');
  if (halves.length > 2) return false;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (halves.length === 2 ? fill < 1 : head.length + tail.length !== 8) return false;

  const toGroups = (tokens, allowIpv4Tail) => {
    const groups = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (i === tokens.length - 1 && allowIpv4Tail && token.includes('.')) {
        if (!isIpv4(token)) return null;
        const [a, b, c, d] = token.split('.').map(Number);
        groups.push((a << 8) | b, (c << 8) | d);
      } else if (/^[0-9a-f]{1,4}$/.test(token)) {
        groups.push(parseInt(token, 16));
      } else {
        return null;
      }
    }
    return groups;
  };

  const headGroups = toGroups(head, false);
  const tailGroups = toGroups(tail, true);
  if (!headGroups || !tailGroups) return false;
  const groups = [...headGroups, ...Array(fill).fill(0), ...tailGroups];
  if (groups.length !== 8) return false;

  if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) return true;
  return groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff && (groups[6] & 0xff00) === 0x7f00;
}

/**
 * 判断已解析的 DNS 目标是否指向本地 listen 监听：
 * 1. listen 必须写成 host:port，未写端口时一律不判定为本地监听；
 * 2. DNS 端口需与 listen 端口一致（DNS 未写端口时按 53）；
 * 3. host 与 listen 的 host 相同；或 DNS 为回环地址且 listen 为通配（0.0.0.0 / ::）或回环地址。
 */
function isLocalListenTarget(target, listen) {
  if (!listen || listen.port.length === 0) return false;
  if (target.host.length === 0 || target.port !== listen.port) return false;
  if (target.host === listen.host) return true;

  const listenHost = listen.host;
  return (
    isLoopbackHost(target.host) &&
    (listenHost.length === 0 || listenHost === '0.0.0.0' || listenHost === '::' || isLoopbackHost(listenHost))
  );
}

/**
 * 判断 DNS 是否应被过滤：公共 DNS、本地监听、回环/未指定地址
 */
function shouldFilterDns(dns, listen) {
  const value = String(dns ?? '')
    .trim()
    .toLowerCase();
  if (value.length === 0 || value === 'system' || value === 'system://') return true;

  const target = parseDnsAddress(value);
  if (isLocalListenTarget(target, listen)) return true;

  return (
    isLoopbackHost(target.host) ||
    target.host === '0.0.0.0' ||
    target.host === '::' ||
    (target.host.length > 0 &&
      (commonDnsIps.has(target.host) || commonDnsKeywords.some((keyword) => target.host.includes(keyword))))
  );
}

/**
 * 判断单个 DNS 是否指向本地 listen 监听（解析后复用 isLocalListenTarget）
 */
function isLocalListenDns(dns, listen) {
  if (dns == null) return false;

  return isLocalListenTarget(parseDnsAddress(dns), listen);
}

/**
 * 判断 policy 条目的 DNS 是否为「有且仅有一条且指向本地监听」，用于改写判定
 */
function isSingleLocalListenDns(dnsValue, listen) {
  const dnsList = normalizeDnsList(dnsValue);

  return dnsList.length === 1 && isLocalListenDns(dnsList[0], listen);
}

/**
 * 按启用中的分流组生成 rule-set DNS 策略，让各分流组规则集走对应组出口解析
 */
function buildRuleSetDnsPolicy() {
  const foreignDnsWithoutSuffix = foreignDNS.map(stripDnsSuffix);
  const ruleSetDnsPolicy = {};

  for (const svc of serviceConfigs) {
    if (
      svc.reject ||
      svc.direct ||
      svc.directFirst ||
      svc.rejectFirst ||
      svc.passFirst ||
      svc.passAfterDirect ||
      svc.passAfterDefault ||
      (!svc.alwaysOn && !ruleOptionsEnable[svc.name]) ||
      !svc.providers
    ) {
      continue;
    }

    for (const [providerName, provider] of Object.entries(svc.providers)) {
      if (provider.behavior !== 'domain' || provider.type === 'inline') continue;
      ruleSetDnsPolicy[`rule-set:${providerName}`] = foreignDnsWithoutSuffix.map((dns) => `${dns}#${svc.name}`);
    }
  }

  return ruleSetDnsPolicy;
}

/**
 * 构建 DNS 与 hosts：保留私有 DNS、节点域名 policy/fake-ip-filter，并按 hosts 改写节点 server
 * hosts 改写条件（满足任意一个条件即可）：
 * 1. proxy-server-nameserver 不存在或为空
 * 2. proxy-server-nameserver 有且仅有一个 DNS，且该 DNS 指向本地监听（listen 需写出端口且端口一致；
 *    host 相同，或 DNS 为回环地址且 listen 为通配 0.0.0.0 / :: 或回环地址）
 * 3. 节点域名的 policy 条目有且仅有一条 DNS，且该 DNS 指向本地监听
 */
function buildDnsAndHostsConfig(config, filteredProxies, ipv6Enabled) {
  const originalDnsConfig = config.dns || {};
  const listen = parseListenValue(originalDnsConfig['listen']);

  const proxyServerNameservers = normalizeDnsList(originalDnsConfig['proxy-server-nameserver']);
  const policyEntries = Object.entries({
    ...originalDnsConfig['nameserver-policy'],
    ...originalDnsConfig['proxy-server-nameserver-policy'],
  });

  const originalProxyDomains = collectProxyDomains(filteredProxies);
  const isOriginalProxyDomain = createDomainMatcher(originalProxyDomains);

  const shouldRewriteByPsn = proxyServerNameservers.length === 1 && isLocalListenDns(proxyServerNameservers[0], listen);
  const shouldRewriteByPolicy = policyEntries.some(
    ([domain, dns]) => isOriginalProxyDomain(domain) && isSingleLocalListenDns(dns, listen),
  );

  const shouldRewriteByHosts = proxyServerNameservers.length === 0 || shouldRewriteByPsn || shouldRewriteByPolicy;

  const mappedProxies = shouldRewriteByHosts ? applyHostsToProxies(filteredProxies, config.hosts) : filteredProxies;

  const proxyDomains = collectProxyDomains(mappedProxies);
  const matchProxyDomain = createDomainMatcher(proxyDomains);

  const privateDNS = [
    ...new Set(
      [...normalizeDnsList(originalDnsConfig['nameserver']), ...proxyServerNameservers]
        .map(stripDnsSuffix)
        .filter((dns) => dns.length > 0 && !shouldFilterDns(dns, listen)),
    ),
  ];

  const nodeDomainPolicies = {};
  for (const [domain, dns] of policyEntries) {
    if (!matchProxyDomain(domain) || dns == null) continue;

    const dnsList = normalizeDnsList(dns)
      .map(stripDnsSuffix)
      .filter((item) => item.length > 0 && !shouldFilterDns(item, listen));
    if (dnsList.length === 0) continue;

    nodeDomainPolicies[domain] = Array.isArray(dns) ? dnsList : dnsList[0];
  }

  if (privateDNS.length > 0) {
    const coveredPatterns = Object.keys(nodeDomainPolicies);
    for (const domain of proxyDomains) {
      if (!coveredPatterns.some((pattern) => matchDomainPattern(pattern, domain))) {
        nodeDomainPolicies[domain] = privateDNS;
      }
    }
  }

  const matchedPolicyDomains = Object.keys(nodeDomainPolicies);
  const proxyServerPolicy =
    proxyDomains.size === matchedPolicyDomains.length &&
    matchedPolicyDomains.every((domain) => proxyDomains.has(domain.toLowerCase()))
      ? simplifyDomainPolicy(nodeDomainPolicies)
      : nodeDomainPolicies;

  const originalFakeIpFilter = normalizeDnsList(originalDnsConfig['fake-ip-filter']);
  const proxyFakeIpFilter = originalFakeIpFilter.filter((pattern) => matchProxyDomain(pattern));

  const dns = {
    enable: true,
    ipv6: ipv6Enabled,
    'use-hosts': true,
    'cache-algorithm': 'arc',
    'use-system-hosts': true,
    'enhanced-mode': 'fake-ip',
    'fake-ip-range': '198.18.0.1/15',
    'fake-ip-range6': '2001:2::1/48',
    'fake-ip-filter': [
      'rule-set:private',
      'rule-set:fakeip_filter',
      'rule-set:cn',
      // Concord 版：原 inline rule-provider fake_ip_compat 改为直接写域名模式，避免 inline 类型告警。
      '+.msftconnecttest.com',
      '+.msftncsi.com',
      'rule-set:remote_mesh',
      'rule-set:remote_control',
      ...(ruleOptionsEnable['FCM'] ? ['rule-set:googlefcm'] : []),
      ...proxyFakeIpFilter,
    ],
    'default-nameserver': defaultDNS,
    'proxy-server-nameserver': proxyServerDNS,
    ...(Object.keys(proxyServerPolicy).length > 0 && {
      'proxy-server-nameserver-policy': proxyServerPolicy,
    }),
    nameserver: foreignDNS,
    'nameserver-policy': {
      '*': 'system',
      'rule-set:private': 'system',
      'rule-set:douyin': ['180.184.1.1#DIRECT', '180.184.2.2#DIRECT'],
      'rule-set:cn': chinaDNS,
      ...buildRuleSetDnsPolicy(),
    },
    'direct-nameserver': chinaDNS,
    'direct-nameserver-follow-policy': true,
  };

  const hosts = {
    'doh.pub': ['1.12.12.12', '120.53.53.53'],
    'dns.google': ['8.8.8.8', '8.8.4.4'],

    // 解决谷歌商店无法下载的问题
    'services.googleapis.cn': 'services.googleapis.com',

    // 屏蔽哔哩哔哩PCDN，解决访问视频/直播卡顿问题
    '+.mcdn.bilivideo.com': ['0.0.0.0'],
    '+.mcdn.bilivideo.cn': ['0.0.0.0'],
    '+.edge.mountaintoys.cn': ['0.0.0.0'],
    '+.h2.smtcdns.net': ['0.0.0.0'],
  };

  return { dns, hosts, proxies: mappedProxies };
}

// --- 主入口 ---

/**
 * 主入口：覆写机场订阅配置，生成完整 FlClash（Concord 内核）配置
 */
function main(config) {
  const newConfig = {};

  const filteredProxies = filterAndNormalizeProxies(config);

  const { customProxies, customProxyNames, customGroup } = buildCustomizeGroups(filteredProxies);

  const generatedRegionGroups = buildRegionGroups(filteredProxies, customProxies);

  const {
    globalGroup,
    functionalGroups,
    functionalRules,
    functionalIpRules,
    priorityRules,
    earlyRules,
    finalRuleProviders,
    chainGroup,
  } = buildFunctionalGroups(filteredProxies, generatedRegionGroups, { customProxyNames, customGroup });

  const ipv6Enabled = ruleOptionsEnable.IPv6总闸 === true;

  const { dns, hosts, proxies: mappedProxies } = buildDnsAndHostsConfig(config, filteredProxies, ipv6Enabled);

  newConfig['dns'] = dns;
  newConfig['hosts'] = hosts;

  newConfig['rules'] = [
    ...priorityRules,
    ...prefixRules,
    ...earlyRules,
    ...(ruleOptionsEnable.屏蔽代理QUIC流量 ? blockForeignQuic : []),
    ...functionalRules,
    'RULE-SET,cn_ip,CN 直连',
    'RULE-SET,private_ip,DIRECT',
    ...functionalIpRules,
    'MATCH,漏网之鱼',
  ];

  newConfig['mixed-port'] = 7890;
  newConfig['allow-lan'] = true;
  newConfig['ipv6'] = ipv6Enabled;
  newConfig['mode'] = 'rule';
  newConfig['log-level'] = 'info';
  newConfig['bind-address'] = '*';
  newConfig['unified-delay'] = true;
  newConfig['tcp-concurrent'] = true;
  newConfig['keep-alive-interval'] = 15;
  newConfig['find-process-mode'] = newConfig.rules.some(rule => rule.startsWith('PROCESS-NAME,')) ? 'strict' : 'off';
  // Concord 版：移除 geo-auto-update、external-controller、external-ui、external-ui-url。

  newConfig['profile'] = {
    'store-selected': true,
    'store-fake-ip': true,
  };

  newConfig['ntp'] = {
    enable: true,
    'write-to-system': false,
    server: 'ntp.aliyun.com',
    port: 123,
    interval: 360,
  };

  // Concord 兼容版 TUN（不写入 stack / auto-redirect / route-exclude-address，避免 unknown_key 告警）。
  // strict-route 设为 false：Windows 下开启严格路由会拦截到局域网 OpenWrt 的流量。
  newConfig['tun'] = {
    enable: true,
    'auto-route': true,
    'strict-route': false,
    'auto-detect-interface': true,
    'congestion-controller': 'bbr',
    'dns-hijack': ['any:53', 'tcp://any:53'],
  };

  newConfig['proxies'] = [...mappedProxies, ...customProxies, ...directProxies];
  newConfig['proxy-groups'] = [
    globalGroup,
    ...functionalGroups,
    ...(customGroup ? [customGroup] : []),
    ...(chainGroup ? [chainGroup] : []),
    ...generatedRegionGroups,
  ];
  newConfig['rule-providers'] = finalRuleProviders;

  return newConfig;
}
