/*
 * Different By Design signup.
 *
 * Any <form data-newsletter-form> posts straight to its Kit form (the action
 * URL), so it also works with JavaScript off. With JavaScript on, we send the
 * same fields in the background and answer on the page.
 *
 * Why Kit's form endpoint and not the Kit API:
 * - Kit applies the form's own settings (confirmation email, spam checks).
 * - It is how someone who unsubscribed can choose to come back. The API's
 *   "create subscriber" call never changes an existing person's state.
 * - Only the email is sent, so a name and assessment fields already saved in
 *   Kit stay as they are. No API key is needed here.
 *
 * Kit answers HTTP 200 even when a signup fails. Only status "success" counts.
 */
(function () {
  var TIMEOUT_MS = 15000;
  var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function isKitUrl(value) {
    try {
      var u = new URL(value);
      return u.protocol === 'https:' && (u.hostname === 'kit.com' || /\.kit\.com$/.test(u.hostname));
    } catch (e) {
      return false;
    }
  }

  function wire(form) {
    var input = form.querySelector('input[name="email_address"]');
    var error = form.querySelector('[data-newsletter-error]');
    var button = form.querySelector('button[type="submit"]');
    var done = document.getElementById(form.getAttribute('data-newsletter-done'));
    if (!input || !error || !button || !done || typeof fetch !== 'function') return;

    var idleLabel = button.textContent;
    var busy = false;

    // Our own messages replace the browser's. Without JavaScript, the browser's stay.
    form.noValidate = true;

    function showError(text, isEmailProblem) {
      error.textContent = text;
      if (isEmailProblem) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
    }

    function clearError() {
      error.textContent = '';
      input.removeAttribute('aria-invalid');
    }

    // aria-disabled (not disabled) so keyboard focus stays on the button.
    function setBusy(on) {
      busy = on;
      button.setAttribute('aria-disabled', String(on));
      button.textContent = on ? 'Signing you up…' : idleLabel;
    }

    // Kit wants a human check: continue on Kit's own page.
    function continueOnKit(url) {
      if (url && isKitUrl(url)) window.location.assign(url);
      else HTMLFormElement.prototype.submit.call(form);
    }

    function handle(data) {
      var fields = (data && data.errors && data.errors.fields) || [];

      if (data && data.status === 'success') {
        form.hidden = true;
        done.hidden = false;
        // The email field is gone, so links to it now go to the thank-you message.
        document.querySelectorAll('a[href="#' + input.id + '"]').forEach(function (a) {
          a.setAttribute('href', '#' + done.id);
        });
        done.focus();
        return;
      }
      if (fields.indexOf('email_address') !== -1) {
        showError('Kit, our email service, didn’t accept that address. Please check it and try again.', true);
        return;
      }
      if ((data && data.status === 'quarantined') || fields.indexOf('bot_quarantine') !== -1) {
        continueOnKit(data.url);
        return;
      }
      throw new Error('Unexpected reply from Kit');
    }

    input.addEventListener('input', clearError);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      clearError();

      input.value = input.value.trim();
      if (!emailOk.test(input.value)) {
        showError('Please enter an email address, like name@example.com.', true);
        return;
      }

      var controller = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;
      setBusy(true);

      fetch(form.action, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new FormData(form),
        signal: controller ? controller.signal : undefined
      }).then(function (res) {
        return res.json();
      }).then(handle).catch(function () {
        showError('That didn’t go through. Your email is still here, so please try again in a moment.', false);
      }).then(function () {
        if (timer) clearTimeout(timer);
        setBusy(false);
      });
    });
  }

  document.querySelectorAll('form[data-newsletter-form]').forEach(wire);
})();
