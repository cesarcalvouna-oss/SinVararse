import type { AlertButton } from 'react-native';

export const Alert = {
  alert(title: string, message = '', buttons: AlertButton[] = [{ text: 'Aceptar' }]) {
    const dialog = document.createElement('dialog');
    dialog.style.cssText = 'width:min(80vw,360px);padding:22px;border-radius:24px;color:white;background:#10233e;border:1px solid #507194;font:16px system-ui;overflow-wrap:anywhere';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const details = document.createElement('p');
    details.textContent = message;
    dialog.append(heading, details);
    buttons.forEach(button => {
      const action = document.createElement('button');
      action.style.cssText = `margin:5px 0;padding:14px;width:100%;font-weight:bold;border:0;border-radius:18px;background:${button.style === 'cancel' ? '#cfe2fa' : '#ffb01c'}`;
      action.textContent = button.text ?? 'Aceptar';
      action.onclick = () => { dialog.close(); button.onPress?.(); };
      dialog.append(action);
    });
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  },
};
