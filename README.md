<div align="center">

# mihomo-override

面向 Mihomo 内核的通用 JavaScript 覆写脚本，原生适配 Bettbox 图形化开关

[快速开始](#快速开始) · [功能说明](#功能说明) · [规则与配置](#规则与配置) · [个人自用变体](#个人自用变体) · [致谢](#致谢)

</div>

---

主体架构参考并修改自 [AIsouler/MyClash](https://github.com/AIsouler/MyClash)（感谢原作者开源贡献），兼容所有支持标准 `main(config)` 覆写的 [Mihomo](https://github.com/MetaCubeX/mihomo) 客户端（推荐使用 [Bettbox](https://github.com/appshubcc/Bettbox) 进行图形化管理）。

- **分流策略**：常用核心服务常驻，其余流媒体、游戏、金融等业务均可按需开关
- **风控隔离**：对部分风控敏感、地区限制的业务独立分组，默认不走常规代理，按需手动切换节点
- **净化拦截**：秋风去广告搭配手机厂商自注册与遥测拦截，同时保留常用服务的防误杀白名单
- **节点处理**：自动整理节点、过滤无效节点，支持地区/倍率/家宽自动分组、自动测速与链式代理

---

## 快速开始

> [!IMPORTANT]
> - 使用本脚本时，请关闭代理客户端自带的 **DNS 覆写**功能，以免覆盖脚本的私有 DNS 与分流解析策略。
> - 脚本仅用于覆写机场提供的有效订阅配置，请勿用于空配置或无节点的骨架文件。
> - Windows 环境下如需防止 DNS 泄露，请关闭系统「智能多宿主名称解析」，或在客户端中开启 [严格路由](https://wiki.metacubex.one/config/inbound/tun/#strict-route)。

### 获取脚本

#### Mihomo 内核通用版（**[bettbox-override.js](/bettbox-override.js)**）

GitHub 直链：

```text
https://raw.githubusercontent.com/gaomolan/mihomo-override/main/bettbox-override.js
```

国内加速链接（无法直连 GitHub 时使用）：

```text
https://fastly.jsdelivr.net/gh/gaomolan/mihomo-override@main/bettbox-override.js
```

#### FlClash（Concord 内核）通用版（**[flclash-override.js](/flclash-override.js)**）

> [!NOTE]
> 适用于最新版 FlClash（内核显示为 `concord`）：已按 Concord 规范移除宿主托管与告警字段、写入 `bbr` 拥塞控制，并默认启用 Concord 原生地区智能选择（`Smart`）组。在 FlClash 中请将扩展模式切为**脚本模式**，并将「网络 → 覆写项」里的 DNS / TUN 覆写项留空。

GitHub 直链：

```text
https://raw.githubusercontent.com/gaomolan/mihomo-override/main/flclash-override.js
```

国内加速链接：

```text
https://fastly.jsdelivr.net/gh/gaomolan/mihomo-override@main/flclash-override.js
```

### 客户端适配

兼容所有支持标准 `main(config)` JavaScript 覆写的 Mihomo 内核客户端（如 Bettbox、Clash Verge Rev、Mihomo Party / Sparkle、FlClash、Clash Nyanpasu、GUI.for.Clash 等）。常见客户端配置方式参考：

| 客户端                               | 导入位置                               | 修改开关方式                                                                        |
|:------------------------------------ |:-------------------------------------- |:----------------------------------------------------------------------------------- |
| **Bettbox（推荐）**                  | 覆写 → 导入远程脚本                    | 图形界面直接勾选，无需改代码                                                        |
| **Clash Verge Rev**                  | 订阅右键 → 编辑扩展脚本 / 全局扩展脚本 | 编辑脚本顶部 `ruleOptionsEnable`                                                    |
| **Mihomo Party / Sparkle**           | 覆写 → 导入远程覆写（JS）              | 编辑脚本顶部 `ruleOptionsEnable`                                                    |
| **FlClash**                          | 扩展模式（脚本模式）→ 通过 URL 导入    | 旧版 Mihomo 内核用 `bettbox-override.js`，新版 Concord 内核用 `flclash-override.js` |
| **其他支持 JS 覆写的 Mihomo 客户端** | 导入远程 JS 覆写脚本                   | 编辑脚本顶部 `ruleOptionsEnable`                                                    |

---

## 功能说明

> [!TIP]
> 首次启用后，建议优先为 `Claude`（默认拒绝连接）以及按需开启的金融/券商分组手动指定合适的节点，其余分组保持默认即可流畅使用。

### 分流策略

策略组分为三层：

- **基础与常驻组**：`默认代理`、`手动选择`、`自动选择`、`CN 直连`、`漏网之鱼`，以及 5 个常驻核心业务组（`AI`、`Google`、`Meta`、`Microsoft`、`Apple`，其中 `Microsoft` 与 `Apple` 附带 `CN 直连` 备选）。
- **默认启用的日常分流组**：`净化拦截`、`Claude`、`Tiktok`、`Twitter`、`Telegram`、`社交`、`流媒体`、`下载`、`FCM`。
- **默认关闭的专项分流组**：`游戏`、`PayPal`、`IBKR`、`Schwab`、`iFast`、`Crypto`、`港新金融`、`国际银行`、`异地组网`、`远控工具`（按需开启即可自动注入对应规则集与策略组）。

### 风控隔离

部分风控敏感、有地区限制的服务默认不走 `默认代理`，而是按以下策略隔离：

| 分组                                | 默认状态             | 默认选项顺序                                  | 设计目的                                                                                                                                           |
|:----------------------------------- |:-------------------- |:--------------------------------------------- |:-------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`Claude`**                        | 启用                 | `REJECT` → `默认代理` → 各地区组              | 首次使用时需手动选定干净落地节点，防止配置重载或节点波动时误走脏 IP 触发封号                                                                       |
| **金融与券商（7 组）**              | 关闭                 | `CN 直连` → `PASS` → `默认代理` → 各地区组    | 覆盖 `PayPal`、`IBKR`、`Schwab`、`iFast`、`Crypto`、`港新金融`、`国际银行`；开启后默认直连避免出口 IP 漂移，次位提供 `PASS` 按需放行               |
| **`FCM` / `异地组网` / `远控工具`** | `FCM` 启用，其余关闭 | `CN 直连` → 代理（组网与远控末位附 `REJECT`） | 同步写入 `fake-ip-filter` 与 `sniffer.skip-domain`（覆盖 Tailscale、向日葵、ToDesk、RustDesk、TeamViewer、AnyDesk 等），避免推送断连与内网穿透异常 |

### 净化拦截

集成秋风去广告规则（`No.Unwelcome` 变体）与国行 Android 设备自注册/系统遥测拦截，支持按开关启停。

<details>
<summary>展开查看广告过滤与遥测拦截详情</summary>

#### 广告与隐私过滤

采用 [AWAvenue-Ads-Rule](https://github.com/TG-Twilight/AWAvenue-Ads-Rule)（秋风广告规则）的 `No.Unwelcome`（`.mrs`）变体：

| 规则分类      | 覆盖内容                              | 本脚本策略 |
|:------------- |:------------------------------------- |:----------:|
| **Ads**       | 常见应用与网页广告                    | 拦截       |
| **Privacy**   | 隐私追踪与数据统计                    | 拦截       |
| **Unwelcome** | 强更检测、云控下发、推送通道、PCDN 等 | 放行       |

选用 `No.Unwelcome` 可在去广告与防追踪的同时，避免误拦软件正常更新检测或业务功能。拦截规则之前还内置了 Spotify 与 TikTok 必要业务域名白名单（随对应分组开关生效），防止误杀。

#### 设备自注册与系统遥测拦截

针对国行 Android 设备后台静默上报硬件信息（运营商终端自注册 DM / AutoReg 及厂商诊断统计），内置域名规则与 Android 进程规则两类拦截：

| 规则类型     | 覆盖范围                                                  | 具体说明                                                                                                                                                                 |
|:------------ |:--------------------------------------------------------- |:------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **域名规则** | 运营商自注册 / vivo / 高通                                | 拦截移动、联通、电信终端自注册端点（`fxltsbl.com`、`dm.wo.com.cn`、`tydevice.com`、`zzhc.vnet.cn`），以及 vivo 诊断上报与高通 QCC 遥测域名                               |
| **进程规则** | 小米 / OPPO / vivo / 华为 / 荣耀 / 魅族 / 摩托罗拉 / 高通 | 通过 `PROCESS-NAME` 拦截各厂商系统自注册服务（`regservice`、`dmregservice`、`AutoRegSms` 等）、`onetrack` / `analytics` / `UEInfoCheck` 等统计组件，以及高通设备统计服务 |

进程规则仅在安卓客户端支持识别应用进程时生效（桌面端与路由器透明代理环境自动忽略）。脚本在检测到 `PROCESS-NAME` 规则时会自动将 `find-process-mode` 设为 `strict`，关闭 `净化拦截` 时自动回落为 `off` 以降低内核开销。

</details>

---

## 规则与配置

> [!NOTE]
> 本章为规则清单与进阶定制参考，日常使用保持默认即可；使用 Bettbox 时，配置开关均可在图形界面直接调整，无需手动修改脚本。

### 引用规则集

所有外部规则集均通过 `fastly.jsdelivr.net` 直连拉取、按策略组开关按需加载（默认每 24 小时更新一次），优先采用 `.mrs` 二进制格式。

<details>
<summary>展开查看全部引用规则集清单</summary>

| 上游来源                                                                                      | 格式   | 用途分组            | 包含规则集                                                                                                                                                                                                                     |
|:--------------------------------------------------------------------------------------------- |:------:|:------------------- |:------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)                       | `.mrs` | 基础直连与 DNS      | `geosite/cn`、`geoip/cn`、`geosite/private`、`geoip/private`、`apple@cn`、`microsoft@cn`、`douyin`、`steam@cn`、`category-game-platforms-download@cn`、`category-games-cn`、`synology`、`tailscale`、`category-remote-control` |
| [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)                       | `.mrs` | 常驻核心组          | `category-ai-!cn`、`google`（域名 + IP）、`meta`、`microsoft`、`apple`                                                                                                                                                         |
| [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)                       | `.mrs` | 常用按需组          | `googlefcm`、`anthropic`、`tiktok@!cn`、`twitter`（域名 + IP）、`telegram`（域名 + IP）、`signal`、`line`、`discord`                                                                                                           |
| [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)                       | `.mrs` | 流媒体              | `youtube`、`apple-tvplus`、`apple-music`、`netflix`（域名 + IP）、`disney`、`hbo`、`primevideo`、`spotify`、`twitch`                                                                                                           |
| [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)                       | `.mrs` | 金融与券商          | `paypal`、`ibkr`、`schwab`、`ifast`、`category-cryptocurrency`、`futu`、`itiger`、`longbridge`、`hsbc`、`standardchartered`、`stripe`、`wise`                                                                                  |
| [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)                       | `.mrs` | 下载、游戏与穿透    | `category-netdisk-!cn`、`category-games-!cn`、`category-proxy-tunnels`                                                                                                                                                         |
| [TG-Twilight/AWAvenue-Ads-Rule](https://github.com/TG-Twilight/AWAvenue-Ads-Rule)             | `.mrs` | 净化拦截            | `AWAvenue-Ads-Rule-Clash-No.Unwelcome.mrs`                                                                                                                                                                                     |
| [wwqgtxx/clash-rules](https://github.com/wwqgtxx/clash-rules)                                 | `.mrs` | Fake-IP 过滤        | `fakeip-filter.mrs`                                                                                                                                                                                                            |
| [SukkaLab/ruleset.skk.moe](https://github.com/SukkaLab/ruleset.skk.moe)                       | `text` | 下载                | `domainset/download.txt`、`non_ip/download.txt`                                                                                                                                                                                |
| [Accademia/Additional_Rule_For_Clash](https://github.com/Accademia/Additional_Rule_For_Clash) | `yaml` | 港新金融 / 国际银行 | `BankHK`、`BankSG`、`BankUS`、`BankUK`、`BankDE`、`BankFR`、`BankNL`、`BankJP`                                                                                                                                                 |
| [geekhuashan/Proxy-Rules](https://github.com/geekhuashan/Proxy-Rules)                         | `yaml` | 成人（自用变体）    | `hentai-park.yaml`（Hentai-Park 中文长尾规则，搭配 `MetaCubeX` 的 `category-porn.mrs`）                                                                                                                                      |

</details>

### 自建节点与链式代理

支持在脚本中添加自建节点，并可开启链式代理，将机场节点作为中转、自建节点作为最终落地。

<details>
<summary>展开查看自定义节点与链式代理配置说明</summary>

在脚本顶部的 `customizeProxies` 数组中填入标准 Mihomo 节点对象即可启用自建节点：

- 自建节点不参与订阅过滤与 `hosts` 改写；若与订阅节点重名，自动添加 `自建-` 前缀。
- 未开启 `链式代理` 时，生成 **`自建节点`** 策略组。
- 将 `ruleOptionsEnable.链式代理` 设为 `true` 时，自动生成 **`链式中转`**（供选择机场中转节点）与 **`链式落地`**（自建落地节点），并自动为自建节点写入 `dialer-proxy: '链式中转'`。

> [!WARNING]
> 开启 `链式代理` 时 `customizeProxies` 不能为空，否则脚本会主动抛出错误并中止覆写。

```js
const customizeProxies = [
  {
    name: '自建-日本-01',
    type: 'vmess',
    server: '5.6.7.8',
    port: 443,
    uuid: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    alterId: 0,
    cipher: 'auto',
    tls: true,
    servername: 'example.com',
    network: 'ws',
    'ws-opts': {
      path: '/path',
      headers: { Host: 'example.com' },
    },
  },
];
```

</details>

### 配置开关参考

脚本在顶部 `ruleOptionsEnable` 中提供了 **34 项** 开关，Bettbox 用户可在图形界面直接调整，其他客户端按需修改对应布尔值即可。

<details>
<summary>展开查看全部 34 项开关及默认值</summary>

#### 基础策略组（2 项）

| 开关       | 默认值 | 说明                                          |
|:---------- |:------:|:--------------------------------------------- |
| `手动选择` | `true` | 生成包含全部节点的手动选择组（首项 `REJECT`） |
| `自动选择` | `true` | 生成包含全部节点的隐藏 `url-test` 组          |

#### 分流策略组（18 项）

| 开关       | 默认值  | 涵盖内容                                                                                      |
|:---------- |:-------:|:--------------------------------------------------------------------------------------------- |
| `净化拦截` | `true`  | AWAvenue 去广告 + 设备自注册/遥测域名与 Android 进程                                          |
| `Claude`   | `true`  | Anthropic / Claude 专用出口（首项 `REJECT`）                                                  |
| `Tiktok`   | `true`  | 海外 TikTok（`tiktok@!cn`）                                                                   |
| `Twitter`  | `true`  | X（Twitter）域名与 IP 段                                                                      |
| `Telegram` | `true`  | Telegram 域名与 IP 段                                                                         |
| `社交`     | `true`  | Signal、Line、Discord                                                                         |
| `流媒体`   | `true`  | YouTube、Apple TV+、Apple Music、Netflix（含 IP）、Disney+、HBO、Prime Video、Spotify、Twitch |
| `下载`     | `true`  | 境外网盘与 Sukka 下载分流（次位 `PASS`）                                                      |
| `游戏`     | `false` | 境外游戏服务（次位 `PASS`）                                                                   |
| `PayPal`   | `false` | PayPal（`CN 直连` → `PASS`）                                                                  |
| `IBKR`     | `false` | 盈透证券（`CN 直连` → `PASS`）                                                                |
| `Schwab`   | `false` | 嘉信理财（`CN 直连` → `PASS`）                                                                |
| `iFast`    | `false` | iFast（`CN 直连` → `PASS`）                                                                   |
| `Crypto`   | `false` | 加密货币平台（`CN 直连` → `PASS`）                                                            |
| `港新金融` | `false` | 富途、老虎、长桥、汇丰、渣打及港新银行（`CN 直连` → `PASS`）                                  |
| `国际银行` | `false` | Stripe、Wise 及美/英/德/法/荷/日银行（`CN 直连` → `PASS`）                                    |
| `异地组网` | `false` | Tailscale 等远程互联（`CN 直连` 优先，末位 `REJECT`）                                         |
| `远控工具` | `false` | 远程控制与内网穿透（`CN 直连` 优先，末位 `REJECT`）                                           |

#### 行为与拓扑开关（14 项）

| 开关                 | 默认值  | 说明                                                           |
|:-------------------- |:-------:|:-------------------------------------------------------------- |
| `FCM`                | `true`  | Google FCM 推送分组，默认 `CN 直连` 并写入 `fake-ip-filter`    |
| `生成地区自动选择组` | `true`  | 生成隐藏 `<地区>-auto`（含低倍率节点时附带 `<地区>-low-auto`） |
| `隐藏地区手动选择组` | `false` | 隐藏地区手动 `select` 策略组                                   |
| `生成高低倍率组`     | `true`  | 生成 `低倍率节点` 与 `高倍率节点` 策略组                       |
| `生成家宽节点组`     | `true`  | 生成 `家宽节点` 策略组                                         |
| `分流组添加所有节点` | `false` | 将全部单节点直接展开到各业务分流组                             |
| `过滤低倍率节点`     | `false` | 从节点列表中剔除低倍率节点                                     |
| `过滤高倍率节点`     | `false` | 从节点列表中剔除高倍率节点                                     |
| `过滤非地区节点`     | `true`  | 按 `excludeFilter` 过滤非地区信息节点                          |
| `屏蔽代理QUIC流量`   | `false` | 拦截非国内目标的 UDP/443 QUIC 流量                             |
| `代理IPV4优先`       | `false` | 将订阅节点统一设为 `ipv4-prefer`（与 IPv6 优先同开时互不生效） |
| `代理IPV6优先`       | `false` | 将订阅节点统一设为 `ipv6-prefer`                               |
| `IPv6总闸`           | `false` | 联动控制顶层 `ipv6` 与 `dns.ipv6`                              |
| `链式代理`           | `false` | 启用链式代理，将 `customizeProxies` 作为 `链式落地`            |

</details>

---

## 个人自用变体

> [!CAUTION]
> 以下三个文件针对作者个人多订阅环境深度定制，**不建议普通用户直接使用**，仅作多订阅拆分与多端协同思路参考。

<details>
<summary>展开查看个人自用变体设计思路与直链</summary>

### 设计与使用思路

1. **多订阅前缀分桶（合并管理、按源测速）**：合并多份机场订阅时，用统一前缀（如 `[A]`、`[B]`、`[C]`）标记节点来源，在脚本顶部只维护 `sourceNames` 与 `prefixFormat` 两行。地区手动组仍按地区汇总全部节点（避免面板膨胀），同时在后台按「来源 × 地区」自动拆出隐藏的 `-Auto` 与 `-LowAuto` 测速组，既能随时固定走某家主力机场，又能一键切备用。
2. **个人命名爱好与面板优化**：地区组统一使用 ISO 三字码（`HKG`/`SGP`/`TWN`/`USA`/`JPN`/`KOR`/`OTHER`），常用业务组与地区自动组分离展示，并通过 `隐藏低倍率节点组` 等开关保持客户端面板清爽。
3. **一套逻辑覆盖三端**：以 Mihomo/Bettbox 脚本为主源，同步派生出 **FlClash（Concord 内核）版**与 **OpenClash 静态覆写配置**（保留节点原始名称，交由 OpenClash 接管监听与 Fake-IP 网段），实现电脑、手机、软路由体验一致。

### 文件列表

- **[bett-full.js](/bett-full.js)**：多订阅组合版（Mihomo / Bettbox），默认启用全部业务分流组，支持按来源前缀拆分隐藏 `-Auto` / `-LowAuto` 测速组、三字码地区组与 `隐藏低倍率节点组` 开关。

```text
https://raw.githubusercontent.com/gaomolan/mihomo-override/main/bett-full.js
```

```text
https://fastly.jsdelivr.net/gh/gaomolan/mihomo-override@main/bett-full.js
```

- **[flclash-full.js](/flclash-full.js)**：`bett-full.js` 的 FlClash（Concord 内核）适配版

```text
https://raw.githubusercontent.com/gaomolan/mihomo-override/main/flclash-full.js
```

```text
https://fastly.jsdelivr.net/gh/gaomolan/mihomo-override@main/flclash-full.js
```

**FlClash 脚本模式导入要点**

1. 先在「设置 → 关于 / 核心状态」确认内核显示为 `concord`；若仍为 `mihomo`，请改用 `bett-full.js`，两套脚本不要混用。
2. 配置页选中机场订阅 → 编辑配置 → 将「扩展模式」切换为**脚本模式**（标准模式只附加规则，不会改写整份配置）。
3. 「前往配置脚本」→「通过URL导入」粘贴上方任一链接，保存后重新应用配置或重启内核。
4. 「网络 → 覆写项」中的 **DNS 覆写项与 TUN 覆写项请留空**，否则会覆盖脚本内置的 DNS 分流与 TUN 设置，导致解析异常或流量误判。
5. Windows 上如需彻底避免 DNS 泄露，请关闭系统「智能多宿主名称解析」；本脚本已关闭 `strict-route` 以便访问局域网 OpenWrt，请勿在 FlClash 覆写项中再开启严格路由。
- **[openclash-full.conf](/openclash-full.conf)**：由 `bett-full.js` 派生的 OpenClash YAML 覆写配置（含按来源拆分的测速组；监听与 Fake-IP 网段由 OpenClash 接管，`find-process-mode: 'off'`）。

```text
https://raw.githubusercontent.com/gaomolan/mihomo-override/main/openclash-full.conf
```

```text
https://fastly.jsdelivr.net/gh/gaomolan/mihomo-override@main/openclash-full.conf
```

</details>

---

## 致谢

感谢以下项目及所有上游规则与图标维护者：

- [AIsouler/MyClash](https://github.com/AIsouler/MyClash)（主体脚本架构参考与部分图标来源）
- [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)（Geosite / GeoIP 核心规则集）
- [TG-Twilight/AWAvenue-Ads-Rule](https://github.com/TG-Twilight/AWAvenue-Ads-Rule)（秋风广告与隐私拦截规则）
- [SukkaLab/ruleset.skk.moe](https://github.com/SukkaLab/ruleset.skk.moe)（下载分流规则集）
- [Accademia/Additional_Rule_For_Clash](https://github.com/Accademia/Additional_Rule_For_Clash)（国际与港新银行分流规则）
- [wwqgtxx/clash-rules](https://github.com/wwqgtxx/clash-rules)（Fake-IP 过滤规则集）
- [geekhuashan/Proxy-Rules](https://github.com/geekhuashan/Proxy-Rules)（Hentai-Park 中文长尾规则集）
- [aaANDkk/Qure_Style_SVG](https://github.com/aaANDkk/Qure_Style_SVG)（策略组 SVG 图标库）
- [Hawaiine/Oasisic-Icons](https://github.com/Hawaiine/Oasisic-Icons)（补充策略组图标库）

> 本仓库所有脚本与配置仅用于网络技术学习与代理客户端规则研究，请遵守当地法律法规。
