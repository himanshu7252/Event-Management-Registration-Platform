const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^(?=(?:\D*\d){7,15}\D*$)\+?[\d ().-]{7,24}$/;

function validLogo(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function readAuthForm(form, registering) {
  const values = Object.fromEntries(new FormData(form));
  const { password } = values;
  const data = registering ? {
    name: values.name.trim(),
    email: values.email.trim(),
    phone: values.phone.trim(),
    password,
    logo: values.logo.trim(),
    description: values.description.trim(),
  } : { email: values.email.trim(), password };

  const errors = {};
  if (registering && !data.name) errors.name = 'Enter your organization name.';
  if (!emailPattern.test(data.email) || data.email.length > 254) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Enter your password.';
  else if (new TextEncoder().encode(password).length > 72 || password.includes('\u0000')) {
    errors.password = 'Use up to 72 UTF-8 bytes with no null characters.';
  } else if (registering && Array.from(password).length < 10) {
    errors.password = 'Use at least 10 characters.';
  }

  if (registering) {
    if (!phonePattern.test(data.phone)) errors.phone = 'Enter a valid phone number.';
    if (!validLogo(data.logo)) errors.logo = 'Enter an HTTPS image URL.';
  }

  return { data, errors };
}

export function authFormError(error) {
  const response = error.response;
  if (response?.status === 409) {
    return { message: 'An account already uses that email.', fields: { email: 'Use a different email or sign in.' } };
  }
  if (response?.status === 400) {
    return { message: 'Check the highlighted fields and try again.', fields: response.data?.errors || {} };
  }
  if (response?.status === 401) return { message: 'Invalid email or password.', fields: {} };
  if (response?.status === 429) return { message: 'Too many attempts. Please try again later.', fields: {} };
  return { message: 'Couldn’t reach the sign-in service. Please try again.', fields: {} };
}
