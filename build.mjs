#!/usr/bin/env node
/**
 * mihomo-override 零依赖构建脚本
 *
 * 从真源生成派生成品：
 *   bett-full.js        -> flclash-full.js, openclash-full.conf
 *   bettbox-override.js -> flclash-override.js
 *
 * 用法：
 *   node build.mjs          重新生成全部派生文件
 *   node build.mjs --check  仅校验成品是否与当前真源一致（不写入文件）
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CHECK_ONLY = process.argv.includes('--check');

const RAW_BASE = 'https://raw.githubusercontent.com/gaomolan/mihomo-override/main';
const CDN_BASE = 'https://fastly.jsdelivr.net/gh/gaomolan/mihomo-override@main';

// OpenClash 动态 filter 下，目前仅 sc 源有低倍率节点（避免生成空的 [cx]/[fy]-LowAuto 组）
const OPENCLASH_LOW_AUTO_SOURCES = ['sc'];

// --- 小工具 ---

function replaceExact(content, target, replacement, label) {
  if (!content.includes(target)) {
    throw new Error(`[build] 未找到预期片段：${label}`);
  }
  const first = content.indexOf(target);
  const second = content.indexOf(target, first + target.length);
  if (second !== -1) {
    throw new Error(`[build] 预期片段不唯一：${label}`);
  }
  return content.slice(0, first) + replacement + content.slice(first + target.length);
}

function replaceRegex(content, regex, replacement, label) {
  if (!regex.test(content)) {
    throw new Error(`[build] 未匹配到预期正则：${label}`);
  }
  return content.replace(regex, replacement);
}

function assertGoRe2Compatible(pattern, label) {
  if (/\(\?[=!<]/.test(pattern)) {
    throw new Error(`[RE2] 正则包含 Go RE2 不支持的零宽断言（${label}）：${pattern}`);
  }
  // 同时用 JS RegExp 验证基本括号/转义语法
  new RegExp(pattern.replace(/^\(\?i\)/, ''), pattern.startsWith('(?i)') ? 'i' : '');
}

// --- 1. Bettbox -> FlClash (Concord 内核) 语义转换 ---

function buildFlClashHeader(variant) {
  if (variant === 'full') {
    return `/**
 * 个人自用多订阅覆写脚本（FlClash Concord 内核版）
 * GitHub 直链：${RAW_BASE}/flclash-full.js
 * 国内加速链接：${CDN_BASE}/flclash-full.js
 *
 * 自动由 build.mjs 从 bett-full.js 生成，请勿直接手改。
 * 按 FlClash/Concord 兼容性裁剪：移除 Bettbox 专用常量、external-controller、external-ui、
 * external-ui-url、tun.stack / tun.auto-redirect、sniffer、inline rule-provider 等字段；
 * 显式写入 Concord 兼容的 tun（congestion-controller: bbr），strict-route 设为 false
 * 以便 Windows 访问局域网 OpenWrt；可选生成地区智能选择（Smart）组。
 * 配套要求：FlClash 扩展模式选「脚本模式」，DNS / TUN 覆写项留空。
 */`;
  }
  return `/**
 * FlClash 通用覆写脚本（Concord 内核版）
 * GitHub 直链：${RAW_BASE}/flclash-override.js
 * 国内加速链接：${CDN_BASE}/flclash-override.js
 *
 * 自动由 build.mjs 从 bettbox-override.js 生成，请勿直接手改。
 * 按 FlClash/Concord 兼容性裁剪：移除 Bettbox 专用常量、external-controller、external-ui、
 * external-ui-url、sniffer、inline rule-provider、rule-provider.proxy、groupBaseOption.expected-status
 * 等 Concord 不读取或触发告警的字段，并过滤 tailscale 类型节点；
 * 显式写入 Concord 兼容的 tun（congestion-controller: bbr、strict-route: true）；
 * 仅保留 Concord 原生智能选择（Smart）策略组（移除所有 url-test 自动选择组）。
 * 配套要求：FlClash 扩展模式选「脚本模式」，DNS / TUN 覆写项留空。
 */`;
}

const STRICT_IS_IP_FN = `/**
 * 判断节点 server 是否为 IP 地址（IPv4 / IPv6），用于从节点域名集合中排除 IP 类型的 server。
 * 严格校验：IPv4 每段 0-255 且不允许前导零；IPv6 支持压缩写法、方括号、zone id 与内嵌 IPv4。
 */
function isIpAddress(server) {
  if (typeof server !== 'string') return false;
  const value = server.trim();
  if (value.length === 0) return false;

  const isIPv4 = (str) => {
    const octets = str.split('.');
    return octets.length === 4 && octets.every((octet) => /^(?:0|[1-9]\\d{0,2})$/.test(octet) && Number(octet) <= 255);
  };

  if (isIPv4(value)) return true;

  let candidate = value;
  if (candidate.startsWith('[') && candidate.endsWith(']')) {
    candidate = candidate.slice(1, -1);
  }
  const zoneIndex = candidate.indexOf('%');
  if (zoneIndex !== -1) {
    const zone = candidate.slice(zoneIndex + 1);
    if (zone.length === 0 || /[\\s%]/.test(zone)) return false;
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
}`;

const SMART_BASE_OPTION_BLOCK = `// smart策略组通用配置（Concord 原生支持：不写 policy-priority）
const smartBaseOption = {
  ...groupBaseOption,
  type: 'smart',
  interval: 600,
  lazy: true,
  tolerance: 50,
  'exclude-type': 'direct',
  icon: \`\${myclashIconBaseUrl}Smart.svg\`,
  hidden: true,
};`;

const CONCORD_TUN_BLOCK = `// Concord 兼容版 TUN（不写入 stack / auto-redirect / route-exclude-address，避免 unknown_key 告警）。
  // strict-route 设为 false：Windows 下开启严格路由会拦截到局域网 OpenWrt 的流量。
  newConfig['tun'] = {
    enable: true,
    'auto-route': true,
    'strict-route': false,
    'auto-detect-interface': true,
    'congestion-controller': 'bbr',
    'dns-hijack': ['any:53', 'tcp://any:53'],
  };`;

function toFlClash(source, variant) {
  let out = source.replace(/\r\n/g, '\n');

  // 1. 头部注释
  out = replaceRegex(out, /^\/\*\*[\s\S]*?\*\//, buildFlClashHeader(variant), `${variant}: header`);

  // 2. 移除 Bettbox 专用常量
  out = replaceExact(
    out,
    `// 适配 Bettbox 自定义配置参数\nconst Compatible_With_Bettbox = { ruleOptionsEnable: true };\n`,
    '',
    `${variant}: Compatible_With_Bettbox decl`
  );
  out = replaceExact(
    out,
    `\n/**\n * 适配 Bettbox 策略组开关\n * 声明哪些开关属于策略组：基础策略组 + 全部分流策略组。\n */\nCompatible_With_Bettbox.policyGroupOptions = serviceConfigs.filter((svc) => !svc.alwaysOn).map((svc) => svc.name);\n`,
    '',
    `${variant}: Compatible_With_Bettbox.policyGroupOptions`
  );

  // 3. Smart 开关配置（override 版只保留 Smart 移除 url-test；full 版保留按来源拆分并附带可选 Smart）
  if (variant === 'override') {
    out = replaceExact(
      out,
      `  自动选择: true, // 是否启用自动选择策略组\n`,
      `  智能选择: true, // 是否启用智能选择（Smart）策略组（Concord 原生支持）\n`,
      `${variant}: base smart toggle`
    );
    out = replaceExact(
      out,
      `  生成地区自动选择组: true, // 是否生成地区自动选择策略组\n`,
      `  生成地区智能选择组: true, // 是否生成地区智能选择（Smart）策略组（Concord 原生支持）\n`,
      `${variant}: region smart toggle`
    );
  } else {
    out = replaceExact(
      out,
      `  生成地区自动选择组: true, // 是否生成地区自动选择策略组\n`,
      `  生成地区自动选择组: true, // 是否生成地区自动选择策略组\n  生成地区智能选择组: false, // 是否生成地区智能选择（Smart）策略组（Concord 原生支持）\n`,
      `${variant}: smart toggle`
    );
  }

  // 4. Concord 版过滤 tailscale 类型节点（Concord proxies 不支持 type: tailscale，避免 proxy_quarantined 告警）
  out = replaceExact(
    out,
    `    if (type === 'direct' || type === 'reject' || type === 'rematch' || type === 'dns') return false;\n`,
    `    if (type === 'direct' || type === 'reject' || type === 'rematch' || type === 'dns' || type === 'tailscale') return false;\n`,
    `${variant}: filter tailscale proxy type`
  );

  // 5. rule-provider 通用配置移除 proxy: 'DIRECT'
  out = replaceExact(
    out,
    `// Rule Providers 通用配置\n`,
    `// Rule Providers 通用配置\n// Concord 版：不写入 rule-provider 的 proxy 字段，避免 unknown_key 告警。\n`,
    `${variant}: ruleProvider comment`
  );
  out = out.replace(/^(const ruleProviderCommon\w+ = \{[\s\S]*?)  proxy: 'DIRECT',\n/gm, '$1');

  // 6. 移除 inline rule-provider（fake_ip_compat / anthropic_core / tech_forums）并展开为普通规则
  out = replaceExact(
    out,
    `  fake_ip_compat: {\n    type: 'inline',\n    behavior: 'domain',\n    payload: ['+.msftconnecttest.com', '+.msftncsi.com'],\n  },\n`,
    '',
    `${variant}: remove fake_ip_compat`
  );
  out = replaceExact(
    out,
    `      'rule-set:fake_ip_compat',\n`,
    `      // Concord 版：原 inline rule-provider fake_ip_compat 改为直接写域名模式，避免 inline 类型告警。\n      '+.msftconnecttest.com',\n      '+.msftncsi.com',\n`,
    `${variant}: inline fake_ip_compat in fake-ip-filter`
  );

  // 将 anthropic_core / tech_forums 两个 inline provider 展开为 DOMAIN-SUFFIX / DOMAIN 规则
  for (const [providerName, targetGroup] of [
    ['anthropic_core', 'Claude'],
    ['tech_forums', 'AI'],
  ]) {
    const provRe = new RegExp(
      `  ${providerName}: \\{\\s*type: 'inline',\\s*behavior: 'domain',\\s*payload: \\[([\\s\\S]*?)\\],\\s*\\},\\n`
    );
    const pm = out.match(provRe);
    if (!pm) throw new Error(`[build] 未找到 inline provider ${providerName} (${variant})`);
    const entries = [...pm[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const rules = entries.map((entry) =>
      entry.startsWith('+.')
        ? `      'DOMAIN-SUFFIX,${entry.slice(2)},${targetGroup}',`
        : `      'DOMAIN,${entry},${targetGroup}',`
    );
    out = out.replace(provRe, '');
    out = replaceExact(
      out,
      `      'RULE-SET,${providerName},${targetGroup}',\n`,
      `      // Concord 版：原 inline rule-provider ${providerName} 改为普通域名规则，避免 inline 类型告警。\n${rules.join('\n')}\n`,
      `${variant}: expand ${providerName}`
    );
  }

  // 7. groupBaseOption 移除 expected-status
  out = replaceExact(
    out,
    `// 策略组公共配置\nconst groupBaseOption = {\n  timeout: 5000,\n  url: 'https://cp.cloudflare.com/generate_204',\n  'expected-status': 204,\n`,
    `// 策略组公共配置\n// Concord 版：移除 expected-status，避免 unknown_key 告警。\nconst groupBaseOption = {\n  timeout: 5000,\n  url: 'https://cp.cloudflare.com/generate_204',\n`,
    `${variant}: groupBaseOption`
  );

  // 8. 注入 smartBaseOption（override 版直接以 smartBaseOption 替代 urlTestBaseOption，并替换基础组自动选择→智能选择）
  if (variant === 'override') {
    out = replaceExact(
      out,
      `// url-test策略组通用配置\nconst urlTestBaseOption = {\n  ...groupBaseOption,\n  type: 'url-test',\n  interval: 600,\n  lazy: true,\n  tolerance: 50,\n  'exclude-type': 'direct',\n  icon: \`\${iconBaseUrl}common/Auto.svg\`,\n  hidden: true,\n};\n`,
      `${SMART_BASE_OPTION_BLOCK}\n`,
      `${variant}: replace urlTestBaseOption with smartBaseOption`
    );
    out = replaceExact(
      out,
      `  {\n    name: '自动选择',\n    baseOption: urlTestBaseOption,\n    includeAll: true,\n    icon: \`\${iconBaseUrl}common/Auto.svg\`,\n  },\n`,
      `  {\n    name: '智能选择',\n    baseOption: smartBaseOption,\n    includeAll: true,\n    icon: \`\${myclashIconBaseUrl}Smart.svg\`,\n  },\n`,
      `${variant}: replace 自动选择 with 智能选择`
    );
  } else {
    out = replaceExact(
      out,
      `  icon: \`\${iconBaseUrl}common/Auto.svg\`,\n  hidden: true,\n};\n`,
      `  icon: \`\${iconBaseUrl}common/Auto.svg\`,\n  hidden: true,\n};\n\n${SMART_BASE_OPTION_BLOCK}\n`,
      `${variant}: smartBaseOption`
    );
  }

  // 9. createRegionGroup 支持可选 Smart 策略组
  if (variant === 'full') {
    out = replaceExact(
      out,
      `function createRegionGroup(name, icon, proxies, lowAutoProxies = null, sourceAutoPools = []) {`,
      `function createRegionGroup(name, icon, proxies, lowAutoProxies = null, sourceAutoPools = [], isGeographicRegion = false) {`,
      `${variant}: createRegionGroup sig`
    );
    out = replaceExact(
      out,
      `  const generateSourceAutoEnabled = ruleOptionsEnable.生成地区自动选择组;\n`,
      `  const generateSourceAutoEnabled = ruleOptionsEnable.生成地区自动选择组;\n  const generateSmartSelectEnabled = ruleOptionsEnable.生成地区智能选择组 && isGeographicRegion;\n`,
      `${variant}: generateSmartSelectEnabled`
    );
    out = replaceExact(
      out,
      `  const groups = [\n    {\n      ...selectBaseOption,\n      name,\n      icon,\n      proxies: [...proxies, ...sourceAutoNames],\n      hidden: hideManualSelectGroupEnabled || (name === lowRateRegionName && hideLowRateGroupEnabled),\n    },\n  ];\n`,
      `  const smartName = \`\${name}-Smart\`;\n\n  const groups = [\n    {\n      ...selectBaseOption,\n      name,\n      icon,\n      proxies: [...(generateSmartSelectEnabled ? [smartName] : []), ...proxies, ...sourceAutoNames],\n      hidden: hideManualSelectGroupEnabled || (name === lowRateRegionName && hideLowRateGroupEnabled),\n    },\n  ];\n\n  if (generateSmartSelectEnabled) {\n    groups.push({\n      ...smartBaseOption,\n      name: smartName,\n      proxies,\n    });\n  }\n`,
      `${variant}: smart group body`
    );
    out = replaceExact(
      out,
      `return createRegionGroup(name, region.icon, proxies, lowAutoProxies, sourceAutoPools);`,
      `return createRegionGroup(name, region.icon, proxies, lowAutoProxies, sourceAutoPools, regionDefinitions.includes(region));`,
      `${variant}: createRegionGroup call`
    );
  } else {
    out = replaceExact(
      out,
      `function createRegionGroup(name, icon, proxies, lowAutoProxies = null) {\n  const generateRegionAutoSelectEnabled = ruleOptionsEnable.生成地区自动选择组;\n  const hideManualSelectGroupEnabled = ruleOptionsEnable.隐藏地区手动选择组;\n  const urlTestName = \`\${name}-auto\`;\n  const lowAutoName = \`\${name}-low-auto\`;\n  const hasLowAuto = Array.isArray(lowAutoProxies) && lowAutoProxies.length > 0;\n\n  const groups = [\n    {\n      ...selectBaseOption,\n      name,\n      icon,\n      proxies: [\n        ...proxies,\n        ...(generateRegionAutoSelectEnabled ? [urlTestName] : []),\n        ...(hasLowAuto ? [lowAutoName] : []),\n      ],\n      hidden: hideManualSelectGroupEnabled,\n    },\n  ];\n\n  if (generateRegionAutoSelectEnabled) {\n    groups.push({\n      ...urlTestBaseOption,\n      name: urlTestName,\n      proxies,\n    });\n  }\n\n  if (hasLowAuto) {\n    groups.push({\n      ...urlTestBaseOption,\n      name: lowAutoName,\n      icon: \`\${iconBaseUrl}common/Available(1).svg\`,\n      proxies: lowAutoProxies,\n    });\n  }\n\n  return groups;\n}`,
      `function createRegionGroup(name, icon, proxies, lowAutoProxies = null, isGeographicRegion = false) {\n  const generateSmartSelectEnabled = ruleOptionsEnable.生成地区智能选择组 && isGeographicRegion;\n  const hideManualSelectGroupEnabled = ruleOptionsEnable.隐藏地区手动选择组;\n  const smartName = \`\${name}-智能选择\`;\n  const lowSmartName = \`\${name}-低倍率智能\`;\n  const hasLowSmart = generateSmartSelectEnabled && Array.isArray(lowAutoProxies) && lowAutoProxies.length > 0;\n\n  const groups = [\n    {\n      ...selectBaseOption,\n      name,\n      icon,\n      proxies: [\n        ...(generateSmartSelectEnabled ? [smartName] : []),\n        ...(hasLowSmart ? [lowSmartName] : []),\n        ...proxies,\n      ],\n      hidden: hideManualSelectGroupEnabled,\n    },\n  ];\n\n  if (generateSmartSelectEnabled) {\n    groups.push({\n      ...smartBaseOption,\n      name: smartName,\n      proxies,\n    });\n  }\n\n  if (hasLowSmart) {\n    groups.push({\n      ...smartBaseOption,\n      name: lowSmartName,\n      icon: \`\${iconBaseUrl}common/Available(1).svg\`,\n      proxies: lowAutoProxies,\n    });\n  }\n\n  return groups;\n}`,
      `${variant}: createRegionGroup smart-only`
    );
    out = replaceExact(
      out,
      `return createRegionGroup(r.name, r.icon, regionGroups[r.name], lowAutoProxies);`,
      `return createRegionGroup(r.name, r.icon, regionGroups[r.name], lowAutoProxies, regionDefinitions.includes(r));`,
      `${variant}: createRegionGroup call`
    );
  }

  // 10. DNS 小修：stripDnsSuffix 空前缀保护（full）、严格 isIpAddress、toDnsList 容错（full）
  if (variant === 'full') {
    out = replaceExact(
      out,
      `  const prefix = str.slice(0, hashIndex).trim();\n`,
      `  const prefix = str.slice(0, hashIndex).trim();\n  if (prefix.length === 0) return '';\n`,
      `${variant}: stripDnsSuffix guard`
    );
  }
  out = replaceRegex(
    out,
    /\/\*\*\n \* 判断节点 server 是否为 IP 地址[\s\S]*?function isIpAddress\(server\) \{[\s\S]*?\n\}/,
    STRICT_IS_IP_FN,
    `${variant}: isIpAddress`
  );
  if (variant === 'full') {
    out = replaceExact(
      out,
      `const originalFakeIpFilter = originalDnsConfig['fake-ip-filter'] || [];`,
      `const originalFakeIpFilter = normalizeDnsList(originalDnsConfig['fake-ip-filter']);`,
      `${variant}: originalFakeIpFilter`
    );
    out = replaceExact(out, `    'fake-ip-filter-mode': 'blacklist',\n`, '', `${variant}: fake-ip-filter-mode`);
  }

  // 11. 移除 mihomo 专用监听/UI/sniffer，写入 Concord TUN
  if (variant === 'full') {
    out = replaceExact(
      out,
      `  newConfig['geo-auto-update'] = false;\n\n  newConfig['external-controller'] = '127.0.0.1:9090';\n  newConfig['external-ui'] = 'ui';\n  newConfig['external-ui-url'] = 'https://github.com/Zephyruso/zashboard/releases/latest/download/dist.zip';\n`,
      `  // Concord 版：移除 geo-auto-update、external-controller、external-ui、external-ui-url。\n`,
      `${variant}: remove controller/ui`
    );
  } else {
    out = replaceExact(
      out,
      `  newConfig['external-controller'] = '127.0.0.1:9090';\n  newConfig['external-ui'] = 'ui';\n  newConfig['external-ui-url'] = 'https://github.com/Zephyruso/zashboard/releases/latest/download/dist.zip';\n`,
      `  // Concord 版：移除 external-controller、external-ui、external-ui-url。\n`,
      `${variant}: remove controller/ui`
    );
  }
  const tunBlock = variant === 'override'
    ? CONCORD_TUN_BLOCK.replace(`'strict-route': false,`, `'strict-route': true,`)
    : CONCORD_TUN_BLOCK;
  out = replaceRegex(
    out,
    /  newConfig\['sniffer'\] = \{[\s\S]*?\n  \};/,
    `  ${tunBlock}`,
    `${variant}: replace sniffer with concord tun`
  );

  // 12. 注释标题对齐 FlClash
  out = out.replace(
    /主入口：覆写机场订阅配置，生成完整 mihomo 配置/,
    '主入口：覆写机场订阅配置，生成完整 FlClash（Concord 内核）配置'
  );

  return out;
}

// --- 2. 零依赖 YAML 序列化器（专用于 OpenClash 配置输出） ---

const YAML_SAFE_BARE = /^[A-Za-z0-9_./:@%+=-]+$/;
const YAML_RESERVED = new Set(['true', 'false', 'null', 'yes', 'no', 'on', 'off', 'y', 'n', '~']);

function formatYamlScalar(val) {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'boolean' || typeof val === 'number') return String(val);
  const str = String(val);
  if (str === '') return '""';
  // URL / 纯路径 / 普通标识符可以不加引号，其余统一 JSON 双引号（YAML 1.2 完全兼容）
  if (
    YAML_SAFE_BARE.test(str) &&
    !YAML_RESERVED.has(str.toLowerCase()) &&
    !/^-?\d+(\.\d+)?$/.test(str) &&
    !str.startsWith('*') &&
    !str.startsWith('&') &&
    !str.startsWith('!') &&
    !str.startsWith('@')
  ) {
    return str;
  }
  return JSON.stringify(str);
}

function formatYamlKey(key) {
  const str = String(key);
  if (/^[A-Za-z0-9_-]+[+!]?$/.test(str)) return str;
  return JSON.stringify(str);
}

function toYaml(value, indent = 0) {
  const pad = ' '.repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          const entries = Object.entries(item).filter(([, v]) => v !== undefined);
          if (entries.length === 0) return `${pad}- {}`;
          return entries
            .map(([k, v], idx) => {
              const prefix = idx === 0 ? `${pad}- ` : `${pad}  `;
              const fk = formatYamlKey(k);
              if (v !== null && typeof v === 'object') {
                if (Array.isArray(v) && v.length === 0) return `${prefix}${fk}: []`;
                if (!Array.isArray(v) && Object.keys(v).length === 0) return `${prefix}${fk}: {}`;
                return `${prefix}${fk}:\n${toYaml(v, Array.isArray(v) ? indent + 2 : indent + 4)}`;
              }
              return `${prefix}${fk}: ${formatYamlScalar(v)}`;
            })
            .join('\n');
        }
        if (Array.isArray(item)) {
          return `${pad}- ${item.length === 0 ? '[]' : '\n' + toYaml(item, indent + 2)}`;
        }
        return `${pad}- ${formatYamlScalar(item)}`;
      })
      .join('\n');
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return '{}';
    return entries
      .map(([k, v]) => {
        const fk = formatYamlKey(k);
        if (v !== null && typeof v === 'object') {
          if (Array.isArray(v) && v.length === 0) return `${pad}${fk}: []`;
          if (!Array.isArray(v) && Object.keys(v).length === 0) return `${pad}${fk}: {}`;
          return `${pad}${fk}:\n${toYaml(v, Array.isArray(v) ? indent : indent + 2)}`;
        }
        return `${pad}${fk}: ${formatYamlScalar(v)}`;
      })
      .join('\n');
  }
  return `${pad}${formatYamlScalar(value)}`;
}

// --- 3. bett-full.js -> openclash-full.conf（动态 Go RE2 filter，无 system DNS 策略） ---

function jsRegexToRe2(regex) {
  let src = regex.source;
  // JS 字母边界零宽断言 -> RE2 等价分组
  src = src.replace(/\(\?<!\[A-Za-z\]\)/g, '(?:^|[^A-Za-z])');
  src = src.replace(/\(\?!\[A-Za-z\]\)/g, '(?:[^A-Za-z]|$)');
  src = src.replace(/\(\?<!\[\\d\.\]\)/g, '(?:^|[^\\d.])');
  const full = regex.ignoreCase ? `(?i)${src}` : src;
  assertGoRe2Compatible(full, regex.toString());
  return full;
}

function buildOpenClashConf(bettFullSource) {
  // 在沙箱中执行 bett-full.js，提取真实的规则、规则集、DNS、hosts、sniffer、策略组骨架
  const sandbox = { console: { log() {}, warn() {}, error() {} } };
  vm.createContext(sandbox);
  const runner = `${bettFullSource}\n;({ main, sourceNames, sourcePrefixes, regionDefinitions, rateRegionDefinitions, lowRateRegionName, groupBaseOption, urlTestBaseOption, iconBaseUrl });`;
  const exported = vm.runInContext(runner, sandbox, { filename: 'bett-full.js' });

  const {
    main,
    sourceNames,
    sourcePrefixes,
    regionDefinitions,
    lowRateRegionName,
    groupBaseOption,
    urlTestBaseOption,
    iconBaseUrl,
  } = exported;

  // 使用最小占位节点跑通 main()，随后把节点清单策略组替换为动态 RE2 filter
  const dummyProxies = [
    { name: 'dummy-node', type: 'ss', server: 'example.com', port: 443, cipher: 'aes-128-gcm', password: 'x' },
  ];
  const cfg = main({ proxies: dummyProxies });

  // 提取直连占位代理（排除 dummy-node）
  const directProxies = cfg.proxies.filter((p) => p.type === 'direct');
  const directExclude = '^🇨🇳 直连';

  // Go RE2 兼容的地区与低倍率核心正则（无任何前瞻/后瞻）
  const regionRe2Core = {};
  const regionRe2Full = {};
  for (const r of regionDefinitions) {
    const body = r.regex.source
      .replace(/\(\?<!\[A-Za-z\]\)/g, '(?:^|[^A-Za-z])')
      .replace(/\(\?!\[A-Za-z\]\)/g, '(?:[^A-Za-z]|$)');
    regionRe2Core[r.name] = body;
    regionRe2Full[r.name] = `(?i)${body}`;
    assertGoRe2Compatible(regionRe2Full[r.name], `region:${r.name}`);
  }

  // 低倍率节点：正向匹配放 filter，负向关键词（剩/期/客户端/软件）放 exclude-filter
  const lowRateCore = `(?:^|[^\\d.])0(?:\\.[0-5]|[*×✕✖⨯⨉x倍])|[*×✕✖⨯⨉x]0|下载|低倍|免费|(?:^|[^A-Za-z])free(?:[^A-Za-z]|$)`;
  const lowRateFilter = `(?i)${lowRateCore}`;
  const lowRateExclude = `${directExclude}|剩|期|客户端|软件`;
  assertGoRe2Compatible(lowRateFilter, 'LowRate filter');
  assertGoRe2Compatible(lowRateExclude, 'LowRate exclude');

  // 构建动态地区与来源自动组
  const dynamicRegionGroups = [];
  const sourceAutoNamesAll = [];

  for (const r of regionDefinitions) {
    const autoRefs = [];
    const regionSubGroups = [];
    if (r.splitBySource) {
      for (let i = 0; i < sourceNames.length; i++) {
        const src = sourceNames[i];
        const prefix = sourcePrefixes[i];
        const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const autoName = `${prefix}${r.name}-Auto`;
        const autoFilter = `(?i)^${escapedPrefix}.*(?:${regionRe2Core[r.name]})`;
        assertGoRe2Compatible(autoFilter, autoName);
        autoRefs.push(autoName);
        sourceAutoNamesAll.push(autoName);
        regionSubGroups.push({
          ...urlTestBaseOption,
          name: autoName,
          'include-all-proxies': true,
          filter: autoFilter,
          'exclude-filter': directExclude,
        });

        if (OPENCLASH_LOW_AUTO_SOURCES.includes(src)) {
          const lowAutoName = `${prefix}${r.name}-LowAuto`;
          const lowAutoFilter = `(?i)^${escapedPrefix}.*(?:(?:${regionRe2Core[r.name]}).*(?:${lowRateCore})|(?:${lowRateCore}).*(?:${regionRe2Core[r.name]}))`;
          assertGoRe2Compatible(lowAutoFilter, lowAutoName);
          autoRefs.push(lowAutoName);
          sourceAutoNamesAll.push(lowAutoName);
          regionSubGroups.push({
            ...urlTestBaseOption,
            name: lowAutoName,
            'include-all-proxies': true,
            filter: lowAutoFilter,
            'exclude-filter': lowRateExclude,
          });
        }
      }
    }

    const regionSelect = {
      ...groupBaseOption,
      type: 'select',
      name: r.name,
      icon: r.icon,
      ...(autoRefs.length > 0 ? { proxies: autoRefs } : {}),
      'include-all-proxies': true,
      filter: regionRe2Full[r.name],
      'exclude-filter': directExclude,
      hidden: false,
    };
    dynamicRegionGroups.push(regionSelect, ...regionSubGroups);
  }

  // LowRate 动态组
  dynamicRegionGroups.push({
    ...groupBaseOption,
    type: 'select',
    name: lowRateRegionName,
    icon: `${iconBaseUrl}common/Available(1).svg`,
    'include-all-proxies': true,
    filter: lowRateFilter,
    'exclude-filter': lowRateExclude,
    hidden: false,
  });

  // OTHER 动态组（排除直连占位、6 个地理地区和低倍率节点）
  const allRegionAlt = Object.values(regionRe2Core).join('|');
  const otherExclude = `(?i)${directExclude}|${allRegionAlt}|${lowRateCore}`;
  assertGoRe2Compatible(otherExclude, 'OTHER exclude');
  dynamicRegionGroups.push({
    ...groupBaseOption,
    type: 'select',
    name: 'OTHER',
    icon: `${iconBaseUrl}common/Global.svg`,
    'include-all-proxies': true,
    'exclude-filter': otherExclude,
    hidden: false,
  });

  // 替换策略组：保留所有功能/基础策略组，将节点列表组替换为动态 RE2 组
  const fullRegionNames = [
    ...regionDefinitions.map((r) => r.name),
    lowRateRegionName,
    'OTHER',
  ];
  const isRegionPlaceholder = (g) => g.name === 'OTHER' || fullRegionNames.includes(g.name);

  const ocGroups = [];
  for (const g of cfg['proxy-groups']) {
    if (isRegionPlaceholder(g)) continue;

    if (g.name === '手动选择') {
      ocGroups.push({
        ...groupBaseOption,
        type: 'select',
        name: '手动选择',
        icon: g.icon,
        proxies: ['REJECT'],
        'include-all-proxies': true,
        'exclude-filter': directExclude,
      });
      continue;
    }

    if (g.name === '自动选择') {
      ocGroups.push({
        ...urlTestBaseOption,
        name: '自动选择',
        'include-all-proxies': true,
        'exclude-filter': directExclude,
      });
      continue;
    }

    // 把 dummy 跑出的地区占位引用修正为完整的地区组 + 来源自动组列表
    let proxies = Array.isArray(g.proxies)
      ? g.proxies.filter((p) => p !== 'dummy-node')
      : undefined;

    if (proxies && (g.name === '默认代理' || g.name === 'GLOBAL' || g.type === 'select')) {
      // 确保默认代理/功能组中包含全部 6 地区 + LowRate + OTHER 以及各来源自动组
      if (g.name === '默认代理') {
        proxies = [...fullRegionNames, ...sourceAutoNamesAll, '手动选择', '自动选择'];
      } else if (g.name === 'GLOBAL') {
        const baseRefs = proxies.filter((p) => !fullRegionNames.includes(p) && !sourceAutoNamesAll.includes(p));
        const regionWithAuto = [];
        for (const r of regionDefinitions) {
          regionWithAuto.push(r.name);
          if (r.splitBySource) {
            for (const src of sourceNames) {
              regionWithAuto.push(`[${src}]${r.name}-Auto`);
            }
          }
        }
        proxies = [...baseRefs, ...regionWithAuto, lowRateRegionName, 'OTHER'];
      } else if (proxies.includes('OTHER')) {
        // 功能策略组：将地区占位区段补齐为 fullRegionNames + sourceAutoNamesAll
        const prefix = proxies.filter((p) => !fullRegionNames.includes(p) && !sourceAutoNamesAll.includes(p));
        proxies = [...prefix, ...fullRegionNames, ...sourceAutoNamesAll];
      }
    }

    ocGroups.push({ ...g, ...(proxies ? { proxies } : {}) });
  }
  ocGroups.push(...dynamicRegionGroups);

  // DNS：移除 OpenClash 自管项，且**强制移除** '*': system 与 rule-set:private: system
  const rawDns = { ...cfg.dns };
  delete rawDns['fake-ip-range'];
  delete rawDns['fake-ip-range6'];
  const policy = { ...(rawDns['nameserver-policy'] || {}) };
  delete policy['*'];
  delete policy['rule-set:private'];
  for (const [k, v] of Object.entries(policy)) {
    if (v === 'system') delete policy[k];
  }

  const ocDns = {
    enable: rawDns.enable,
    ipv6: rawDns.ipv6,
    'use-hosts': rawDns['use-hosts'],
    'cache-algorithm': rawDns['cache-algorithm'],
    'use-system-hosts': rawDns['use-system-hosts'],
    'enhanced-mode': rawDns['enhanced-mode'],
    'fake-ip-filter-mode': rawDns['fake-ip-filter-mode'],
    'fake-ip-filter': rawDns['fake-ip-filter'],
    'nameserver-policy': policy,
    'direct-nameserver-follow-policy': rawDns['direct-nameserver-follow-policy'],
    'nameserver!': rawDns.nameserver,
    'default-nameserver!': rawDns['default-nameserver'],
    'proxy-server-nameserver!': rawDns['proxy-server-nameserver'],
    'direct-nameserver!': rawDns['direct-nameserver'],
    'respect-rules': rawDns['respect-rules'],
    'fallback!': [],
  };

  // 组装最终 OpenClash YAML 对象（OpenClash 管理监听端口与 Fake-IP 范围）
  const ocDoc = {
    'proxies+': directProxies,
    dns: ocDns,
    hosts: cfg.hosts,
    rules: cfg.rules,
    'allow-lan': cfg['allow-lan'],
    ipv6: cfg.ipv6,
    mode: cfg.mode,
    'log-level': cfg['log-level'],
    'bind-address': cfg['bind-address'],
    'unified-delay': cfg['unified-delay'],
    'tcp-concurrent': cfg['tcp-concurrent'],
    'keep-alive-interval': cfg['keep-alive-interval'],
    'find-process-mode': cfg['find-process-mode'],
    'geo-auto-update': cfg['geo-auto-update'],
    profile: cfg.profile,
    ntp: cfg.ntp,
    sniffer: cfg.sniffer,
    'proxy-groups': ocGroups,
    'rule-providers!': cfg['rule-providers'],
  };

  const header = [
    '# Generated from bett-full.js by build.mjs. OpenClash manages its listeners and Fake-IP ranges.',
    `# GitHub 直链：${RAW_BASE}/openclash-full.conf`,
    `# 国内加速链接：${CDN_BASE}/openclash-full.conf`,
    '[YAML]',
  ].join('\n');

  return `${header}\n${toYaml(ocDoc)}\n`;
}

// --- 主流程 ---

function main() {
  const bettFull = fs.readFileSync(path.join(__dirname, 'bett-full.js'), 'utf8');
  const bettOverride = fs.readFileSync(path.join(__dirname, 'bettbox-override.js'), 'utf8');

  const outputs = [
    { file: 'flclash-full.js', content: toFlClash(bettFull, 'full') },
    { file: 'flclash-override.js', content: toFlClash(bettOverride, 'override') },
    { file: 'openclash-full.conf', content: buildOpenClashConf(bettFull) },
  ];

  // 自检：确保 openclash-full.conf 不含 system DNS 策略
  const ocText = outputs.find((o) => o.file === 'openclash-full.conf').content;
  if (/['"]?\*['"]?:\s*system\b/.test(ocText) || /rule-set:private:\s*system\b/.test(ocText)) {
    throw new Error('[check] openclash-full.conf 仍包含 system DNS 策略！');
  }

  let stale = 0;
  for (const { file, content } of outputs) {
    const targetPath = path.join(__dirname, file);
    const existing = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf8').replace(/\r\n/g, '\n') : null;
    if (existing === content) {
      console.log(`OK    ${file} (up to date)`);
      continue;
    }
    if (CHECK_ONLY) {
      console.error(`STALE ${file}`);
      stale++;
    } else {
      fs.writeFileSync(targetPath, content, 'utf8');
      console.log(`BUILT ${file} (${content.split('\n').length} lines)`);
    }
  }

  if (CHECK_ONLY && stale > 0) {
    process.exit(1);
  }
}

main();
