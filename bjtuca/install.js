const versionLine = document.getElementById('app-splash-version');
if (versionLine) {
  try {
    const cached = localStorage.getItem('bjtuca.releaseVersion');
    if (cached) versionLine.textContent = '版本 ' + cached;
  } catch {}
  fetch('../release.json', {cache:'no-cache'})
    .then(response => response.ok ? response.json() : null)
    .then(release => {
      if (!release?.ver) return;
      const version = [release.ver, release.name].filter(Boolean).join(' ');
      versionLine.textContent = '版本 ' + version;
      localStorage.setItem('bjtuca.releaseVersion', version);
    })
    .catch(() => {}); // Offline: keep the cached or bundled release name.
}

const statusText = document.querySelector('p');
const track = document.querySelector('.track');
const actions = document.querySelector('.actions');
if (track && actions.querySelector('a') && statusText.textContent.startsWith('请在当前浏览器')) {
  const fallback = statusText.textContent;
  statusText.textContent = '正在连接课程助手扩展…';
  track.hidden = false;
  actions.hidden = true;
  // The extension replaces the status on connection or error, or navigates directly.
  const timer = setTimeout(() => { statusText.textContent = fallback; }, 4000);
  const observer = new MutationObserver(() => {
    clearTimeout(timer);
    observer.disconnect();
    track.hidden = true;
    actions.hidden = false;
  });
  observer.observe(statusText, {childList:true});
}

navigator.serviceWorker.register('./sw.js');
window.addEventListener('beforeinstallprompt',event => {
  event.preventDefault();
  const button = document.querySelector('#install');
  button.hidden = false;
  button.onclick = () => {
    button.hidden = true;
    event.prompt();
  };
});
