const MAX_TRIES = 5;

//someone else saved the same document in between, so load it and do the change again
async function retryOnConflict(work) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (err) {
      const conflict = err.name === 'VersionError' || err.code === 11000;
      if (!conflict || attempt >= MAX_TRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, attempt * (20 + Math.random() * 80)));
    }
  }
}

module.exports = { retryOnConflict };
