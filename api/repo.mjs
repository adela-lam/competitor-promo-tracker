// Tells the page which GitHub repo it was deployed from (Vercel sets these automatically).
export default function handler(req, res) {
  const { VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: slug } = process.env;
  res.setHeader('Cache-Control', 's-maxage=86400');
  res.status(200).json({ url: owner && slug ? `https://github.com/${owner}/${slug}` : null });
}
