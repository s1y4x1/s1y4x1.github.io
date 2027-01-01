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
