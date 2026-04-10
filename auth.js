// auth.js
document.addEventListener('DOMContentLoaded', () => {
  const container = document.querySelector('.auth-container');
  const registerBtn = document.querySelector('.register-btn');
  const loginBtn = document.querySelector('.login-btn');

  if (registerBtn && loginBtn && container) {
    registerBtn.addEventListener('click', () => {
      container.classList.add('active');
    });

    loginBtn.addEventListener('click', () => {
      container.classList.remove('active');
    });
  }

  // Handle password mismatch on registration
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', function (e) {
      const passHidden = document.getElementById('register-password_hidden');
      const passConfirmHidden = document.getElementById('passwordConfirm_hidden');
      const password = passHidden ? passHidden.value : document.getElementById('register-password').value;
      const passwordConfirm = passConfirmHidden ? passConfirmHidden.value : document.getElementById('passwordConfirm').value;

      if (password !== passwordConfirm) {
        e.preventDefault();

        // Create error message
        const errorDiv = document.createElement('div');
        errorDiv.style.cssText = 'background: #f8d7da; color: #721c24; padding: 10px; border-radius: 8px; margin-bottom: 1rem; text-align: center; border: 1px solid #f5c6cb; font-size: 14px;';
        errorDiv.innerHTML = '<strong>Passwords do not match!</strong>';

        // Remove any existing error messages
        const existingError = document.querySelector('.password-error');
        if (existingError) {
          existingError.remove();
        }

        errorDiv.className = 'password-error';
        registerForm.insertBefore(errorDiv, registerForm.firstChild);

        setTimeout(() => {
          errorDiv.remove();
        }, 5000);
      }
    });
  }

  // Password Masking logic
  document.querySelectorAll('input[type="password"]').forEach(input => {
    const hiddenInput = document.createElement('input');
    hiddenInput.type = 'hidden';
    hiddenInput.name = input.name;
    hiddenInput.id = input.id + "_hidden";
    
    // Prevent default form data handling for the visible input
    input.removeAttribute('name');
    input.type = 'text';
    input.style.fontFamily = 'monospace';
    input.style.letterSpacing = '2px';
    
    // Disable paste/copy/cut to prevent complex selection masking issues
    input.addEventListener('paste', e => e.preventDefault());
    input.addEventListener('copy', e => e.preventDefault());
    input.addEventListener('cut', e => e.preventDefault());
    
    input.parentNode.insertBefore(hiddenInput, input.nextSibling);

    let realPass = "";
    let maskTimeout;

    input.addEventListener('input', function(e) {
      clearTimeout(maskTimeout);
      let currentPos = input.selectionStart;
      let visibleVal = input.value;
      const diff = visibleVal.length - realPass.length;

      if (diff > 0) {
        const addedStr = visibleVal.substring(currentPos - diff, currentPos);
        realPass = realPass.substring(0, currentPos - diff) + addedStr + realPass.substring(currentPos - diff);
      } else if (diff < 0) {
        const removedNum = -diff;
        realPass = realPass.substring(0, currentPos) + realPass.substring(currentPos + removedNum);
      }

      hiddenInput.value = realPass;

      let displayStr = "";
      for (let i = 0; i < realPass.length; i++) {
        if (diff > 0 && i >= currentPos - diff && i < currentPos) {
          displayStr += realPass[i];
        } else {
          displayStr += "•";
        }
      }
      
      input.value = displayStr;
      input.setSelectionRange(currentPos, currentPos);

      // Mask after 1.2s delay
      maskTimeout = setTimeout(() => {
        let fullMask = "";
        for (let i = 0; i < realPass.length; i++) {
          fullMask += "•";
        }
        let pos = input.selectionStart;
        input.value = fullMask;
        input.setSelectionRange(pos, pos);
      }, 1200);
    });
  });
});
