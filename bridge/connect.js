const button = document.getElementById('connect');
const status = document.getElementById('status');
if (!window.opener) {
  button.disabled = true;
  status.textContent = 'Otwórz to okno przyciskiem „Połącz z komputerem” na stronie LibrusPlus.';
}
button.onclick = () => {
  const channel = new MessageChannel();
  channel.port1.onmessage = async ({data}) => {
    if (!data || !['feed','login','logout'].includes(data.path)) return;
    try {
      const response = await fetch('/api/' + data.path,{method:'POST',headers:{'X-Panel':'1'}});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      channel.port1.postMessage({id:data.id,result});
    } catch (e) {
      channel.port1.postMessage({id:data.id,error:e.message || 'Błąd połączenia.'});
    }
  };
  window.opener.postMessage('librusplus-connect','https://aybzyy.github.io',[channel.port2]);
  button.disabled = true;
  status.textContent = 'Wróć do karty LibrusPlus i wybierz „Zaloguj przez LIBRUS”. Pozostaw to okno otwarte.';
};
