/* Draft Night online backend (Firebase).
   Gives the page the same db, user and assets objects it used inside Claude,
   so script.js does not need to know where the data lives. */
(function () {
  var cache = window.__assets = {};
  var ready = null;

  function rand32() {
    var a = new Uint8Array(16); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function snap(s) { return { exists: s.exists, id: s.id, data: function () { return s.data(); } }; }
  function clean(o) { return JSON.parse(JSON.stringify(o)); }

  function toDataUrl(blob, type) {
    return new Promise(function (resolve, reject) {
      if (type === "image/svg+xml") {
        var fr = new FileReader(); fr.onload = function () { resolve(fr.result); }; fr.onerror = reject; fr.readAsDataURL(blob); return;
      }
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        var s = Math.min(1, 256 / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        resolve(c.toDataURL(type === "image/jpeg" ? "image/jpeg" : "image/png", 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Could not read that image.")); };
      img.src = url;
    });
  }

  function makeDb(fs) {
    return {
      doc: function (path) {
        var r = fs.doc(path), isPick = path.indexOf("picks/") === 0;
        return {
          get: function () { return r.get().then(snap); },
          set: function (o) {
            var data = clean(o);
            if (!isPick) return r.set(data);
            // A pick may only be created once, so two people cannot take the same slot.
            return fs.runTransaction(function (t) {
              return t.get(r).then(function (s) {
                if (s.exists) throw new Error("Another pick landed first. Check the board and try again.");
                t.set(r, data);
              });
            });
          },
          delete: function () { return r.delete(); },
          onSnapshot: function (ok, err) { return r.onSnapshot(function (s) { ok(snap(s)); }, err); }
        };
      },
      collection: function (name) {
        var c = fs.collection(name);
        return {
          onSnapshot: function (ok, err) {
            return c.onSnapshot(function (q) {
              ok({ docs: q.docs.map(function (d) { return { id: d.id, data: function () { return d.data(); } }; }) });
            }, err);
          }
        };
      }
    };
  }

  function makeUser(auth) {
    return {
      id: function () { return Promise.resolve(auth.currentUser ? auth.currentUser.uid : null); },
      canEdit: function () { return Promise.resolve(true); },
      can: function () { return Promise.resolve(true); },
      profiles: function () { return Promise.resolve({}); }
    };
  }

  function makeAssets(fs) {
    return {
      upload: function (blob, opts) {
        var type = (opts && opts.type) || blob.type || "image/png";
        return toDataUrl(blob, type).then(function (url) {
          if (url.length > 700000) throw new Error("That image is too large.");
          var id = rand32();
          return fs.collection("assets").doc(id).set({ d: url, t: Date.now() }).then(function () {
            cache[id] = url; window.dispatchEvent(new Event("assets")); return { id: id };
          });
        });
      }
    };
  }

  function setup() {
    if (ready) return ready;
    var c = window.FIREBASE_CONFIG;
    if (!window.firebase || !c || !c.apiKey || /PASTE/.test(c.apiKey)) { ready = Promise.resolve(null); return ready; }
    try { firebase.initializeApp(c); } catch (e) {}
    var fs = firebase.firestore(), auth = firebase.auth();
    ready = auth.signInAnonymously().catch(function () {}).then(function () {
      fs.collection("assets").onSnapshot(function (q) {
        q.docs.forEach(function (d) { cache[d.id] = d.data().d; });
        window.dispatchEvent(new Event("assets"));
      }, function () {});
      return { fs: fs, auth: auth };
    });
    return ready;
  }

  window.claude = {
    use: function (name) {
      return setup().then(function (x) {
        if (!x) return null;
        if (name === "db") return makeDb(x.fs);
        if (name === "user") return makeUser(x.auth);
        if (name === "assets") return makeAssets(x.fs);
        return null;
      });
    }
  };
})();
