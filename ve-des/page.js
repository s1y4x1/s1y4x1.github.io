(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const defaults = ['JyD@2026', 'Ve5.4Sec', 'Log!nEnc'];
  const endpoint = 'http://123.121.147.7:88/ve/back/core/base/person/R005_P.shtml?para=570820F5E1FC9260A1B9D87499FD2190AF113E5A83A421CC&jrName=';
  const supplemental = new Map();
  let dictionary;
  let loading;
  let revision = 0;
  let conversionTimer;
  let direction = 'forward';
  let reverseDictionary;
  let missingGroups = [];
  let gbkMap;
  const mode = () => document.querySelector('input[name="mode"]:checked').value;
  const validCipher = value => typeof value === 'string' && /^[0-9a-f]{16}$/i.test(value);

  function status(message, error = false) {
    $('status').textContent = message;
    $('status').dataset.error = String(error);
  }

  function invalidate() {
    revision++;
    $(direction === 'reverse' ? 'source' : 'output').value = '';
    $('copy').disabled = true;
    $('open-login').disabled = true;
    $('open-login').hidden = mode() !== 'dictionary';
    $('recovery').hidden = true;
    status('');
  }

  function scheduleConvert(event) {
    clearTimeout(conversionTimer);
    if (event?.target === $('source')) direction = 'forward';
    if (event?.target === $('output')) direction = 'reverse';
    invalidate();
    if (event?.isComposing) return;
    conversionTimer = setTimeout(() => { void convert(); }, 150);
  }

  function addKey(value = '') {
    const row = document.createElement('div');
    row.className = 'key';
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.spellcheck = false;
    input.autocomplete = 'off';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '移除';
    remove.onclick = () => { row.remove(); renumberKeys(); scheduleConvert(); };
    row.append(label, input, remove);
    $('keys').append(row);
    renumberKeys();
  }

  function renumberKeys() {
    [...$('keys').children].forEach((row, index) => {
      const input = row.querySelector('input');
      input.id = 'key-' + index;
      const label = row.querySelector('label');
      label.textContent = '密钥 ' + (index + 1);
      label.htmlFor = input.id;
      row.querySelector('button').setAttribute('aria-label', '移除密钥 ' + (index + 1));
    });
  }

  async function loadDictionary(reload = false) {
    if (loading) return loading;
    if (dictionary && !reload) return dictionary;
    $('dictionary-status').textContent = '正在读取字典…';
    $('reload-dictionary').disabled = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    loading = (async () => {
      const response = await fetch('../R005_P_DES.json', {cache: reload ? 'reload' : 'default', signal: controller.signal});
      if (!response.ok) throw new Error('字典读取失败：HTTP ' + response.status);
      const data = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('字典格式无效');
      dictionary = data;
      reverseDictionary = undefined;
      $('dictionary-status').textContent = '已读取 ' + Object.keys(data).length.toLocaleString() + ' 个分组';
      return data;
    })().catch(error => {
      const message = error.name === 'AbortError' ? '读取字典超时，请重试' : error.message;
      $('dictionary-status').textContent = message;
      throw new Error(message);
    }).finally(() => {
      clearTimeout(timeout);
      loading = undefined;
      $('reload-dictionary').disabled = false;
    });
    return loading;
  }

  function encodeGbk(value) {
    if (/^[\x00-\x7f]*$/.test(value)) return encodeURIComponent(value);
    if (!gbkMap) {
      gbkMap = new Map();
      const decoder = new TextDecoder('gbk', {fatal:true});
      for (let hi = 0x81; hi <= 0xfe; hi++) {
        for (let lo = 0x40; lo <= 0xfe; lo++) {
          if (lo === 0x7f) continue;
          try {
            const char = decoder.decode(Uint8Array.of(hi, lo));
            if (!gbkMap.has(char)) gbkMap.set(char, '%' + hi.toString(16).toUpperCase() + '%' + lo.toString(16).toUpperCase());
          } catch { /* Unassigned GBK byte pair. */ }
        }
      }
    }
    return [...value].map(char => {
      if (char.charCodeAt(0) <= 0x7f) return encodeURIComponent(char);
      if (!gbkMap.has(char)) throw new Error('此分组包含 GBK 无法表示的字符，不能准确生成接口链接');
      return gbkMap.get(char);
    }).join('');
  }

  function showMissing(groups) {
    missingGroups = groups;
    $('missing').replaceChildren();
    for (const [index, group] of groups.entries()) {
      const li = document.createElement('li');
      const name = document.createElement('code');
      name.textContent = JSON.stringify(group);
      li.append(name, ' ');
      try {
        const url = endpoint + encodeGbk(group);
        const link = document.createElement('a');
        link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.textContent = '打开查询';
        const copyLink = document.createElement('button');
        copyLink.type = 'button'; copyLink.className = 'secondary'; copyLink.textContent = '复制查询链接';
        copyLink.onclick = () => copyText(url, '已复制查询链接');
        li.append(link, ' ', copyLink);
      } catch (error) {
        li.append(error.message);
      }
      const label = document.createElement('label');
      label.className = 'field'; label.htmlFor = 'missing-' + index;
      label.textContent = '接口响应 / jrName';
      const input = document.createElement('textarea');
      input.id = label.htmlFor; input.spellcheck = false;
      input.placeholder = '粘贴响应 JSON 或 16 位十六进制密文';
      li.append(label, input);
      $('missing').append(li);
    }
    $('recovery').hidden = false;
  }

  async function convert() {
    clearTimeout(conversionTimer);
    invalidate();
    const current = revision;
    const selected = mode();
    if (direction === 'reverse') {
      await reverse(current, selected);
      return;
    }
    const raw = $('source').value;
    const source = selected === 'dictionary' ? raw.trim() : raw;
    try {
      if (!source.length) return;
      let result;
      if (selected === 'dictionary') {
        status('正在查询字典…');
        let data;
        let readError = '';
        try { data = await loadDictionary(); }
        catch (error) { data = {}; readError = error.message + '；'; }
        if (revision !== current) return;
        const groups = [];
        for (let offset = 0; offset < source.length; offset += 4) groups.push(source.slice(offset, offset + 4));
        const values = groups.map(group => supplemental.get(group) ?? (Object.hasOwn(data, group) ? data[group] : undefined));
        const missing = [...new Set(groups.filter((_, index) => !validCipher(values[index])))];
        if (missing.length) {
          showMissing(missing);
          status(readError + '有 ' + missing.length + ' 个分组缺失或密文无效，请按下方说明手动获取', true);
          return;
        }
        result = values.join('').toUpperCase();
        status('转换完成 · ' + groups.length + ' 个分组 · ' + result.length + ' 位十六进制');
      } else {
        const keys = [...$('keys').querySelectorAll('input')].map(input => input.value);
        result = VeDes.encrypt(source, keys);
        status('加密完成 · ' + keys.length + ' 个密钥 · ' + result.length + ' 位十六进制');
      }
      $('output').value = result;
      $('copy').disabled = false;
      $('open-login').disabled = selected !== 'dictionary';
    } catch (error) {
      if (revision === current) status(error.message || String(error), true);
    }
  }

  async function reverse(current, selected) {
    const cipher = $('output').value.trim().toUpperCase();
    if (!cipher) return;
    try {
      if (!/^[0-9A-F]+$/.test(cipher) || cipher.length % 16) throw new Error('密文必须是长度为 16 的倍数的十六进制文本');
      let result;
      if (selected === 'dictionary') {
        status('正在反查字典…');
        let data;
        try { data = await loadDictionary(); }
        catch (error) { if (!supplemental.size) throw error; data = {}; }
        if (current !== revision) return;
        if (!reverseDictionary) {
          reverseDictionary = new Map();
          const entries = new Map([...Object.entries(data), ...supplemental]);
          for (const [group, value] of entries) {
            if (!group.length || group.length > 4 || !validCipher(value)) continue;
            const block = value.toUpperCase();
            if (!reverseDictionary.has(block)) reverseDictionary.set(block, []);
            reverseDictionary.get(block).push(group);
          }
        }
        const groups = [], issues = [];
        const count = cipher.length / 16;
        for (let offset = 0; offset < cipher.length; offset += 16) {
          const block = cipher.slice(offset, offset + 16);
          const candidates = (reverseDictionary.get(block) || []).filter(group => offset + 16 === cipher.length || group.length === 4);
          if (candidates.length === 1) groups.push(candidates[0]);
          else issues.push('第 ' + (offset / 16 + 1) + ' 块 ' + block + (candidates.length ? ' 存在多个匹配：' + candidates.map(value => JSON.stringify(value)).join('、') : '：字典中没有匹配的分组'));
        }
        if (issues.length) throw new Error(issues.join('\n'));
        result = groups.join('');
        status('反向转换完成 · ' + count + ' 个分组');
      } else {
        const keys = [...$('keys').querySelectorAll('input')].map(input => input.value);
        result = VeDes.decrypt(cipher, keys);
        status('解密完成 · ' + keys.length + ' 个密钥（请核对原文，DES 不验证密钥正确性）');
      }
      $('source').value = result;
      $('copy').disabled = false;
      $('open-login').disabled = selected !== 'dictionary';
    } catch (error) {
      if (current === revision) status(error.message || String(error), true);
    }
  }

  async function copyText(value, message) {
    try { await navigator.clipboard.writeText(value); status(message); }
    catch { status('复制失败，请手动选择文本复制', true); }
  }

  document.querySelectorAll('input[name="mode"]').forEach(input => input.addEventListener('change', () => {
    $('dictionary-mode').hidden = mode() !== 'dictionary';
    $('encrypt-mode').hidden = mode() !== 'encrypt';
    void convert();
  }));
  for (const target of [$('source'), $('output'), $('keys')]) {
    target.addEventListener('input', scheduleConvert);
    target.addEventListener('compositionend', scheduleConvert);
  }
  $('add-key').onclick = () => { addKey(); scheduleConvert(); $('keys').lastElementChild.querySelector('input').focus(); };
  $('reset-keys').onclick = () => { $('keys').replaceChildren(); defaults.forEach(addKey); void convert(); };
  $('reload-dictionary').onclick = async () => {
    clearTimeout(conversionTimer);
    invalidate();
    try { await loadDictionary(true); void convert(); }
    catch (error) { status(error.message, true); }
  };
  $('copy').onclick = () => copyText($('output').value, '已复制结果');
  $('open-login').onclick = () => {
    const value = $('output').value.trim().toUpperCase();
    if (mode() !== 'dictionary' || !value || $('open-login').disabled) return;
    window.open('http://123.121.147.7:88/ve/s.shtml?loginType=2&login=main_2&username=' + encodeURIComponent(value), '_blank', 'noopener,noreferrer');
  };
  $('apply-missing').onclick = () => {
    try {
      const additions = missingGroups.map((group, index) => {
        let value = $('missing-' + index).value.trim();
        if (value.startsWith('{')) value = JSON.parse(value).jrName;
        if (!validCipher(value)) throw new Error('分组 ' + JSON.stringify(group) + ' 需要 16 位十六进制 jrName');
        return [group, value.toUpperCase()];
      });
      additions.forEach(([group, value]) => supplemental.set(group, value));
      reverseDictionary = undefined;
      void convert();
    } catch (error) { status(error.message, true); }
  };
  defaults.forEach(addKey);
  void loadDictionary().catch(error => status(error.message, true));
})();
