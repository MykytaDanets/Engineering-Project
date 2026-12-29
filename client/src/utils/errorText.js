//what to show the user for a failed request
export function errorText(err, fallback = 'Something went wrong') {
  if (err?.response) return err.response.data?.message || fallback;
  if (err?.isAxiosError) return 'Could not reach the server. Check your connection.';
  return err?.message || fallback;
}
