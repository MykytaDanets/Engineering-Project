export function newPasswordErrors(password, confirm) {
  const errors = {};
  if (!password) errors.password = 'Password is required';
  else if (password.length < 6) errors.password = 'At least 6 characters';
  if (confirm !== password) errors.confirm = 'Passwords do not match';
  return errors;
}
