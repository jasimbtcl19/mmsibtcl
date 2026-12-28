import { db, getProfile } from "../firebase/app.js";
import { $, requireUser } from "./common.js";
import { updateProfile, updatePassword, verifyBeforeUpdateEmail, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const user = await requireUser();
const ref = doc(db, "users", user.uid);
const profile = await getProfile(user.uid);
const token = await user.getIdTokenResult(true);
const usesPassword = user.providerData.some(function (p) { return p.providerId === "password"; });
let photo = null;

$("name").value = profile.name || user.displayName || "";
$("email-now").textContent = "Current email: " + user.email;
if (profile.photoURL || user.photoURL) {
  $("preview").referrerPolicy = "no-referrer";
  $("preview").src = profile.photoURL || user.photoURL;
  $("preview").hidden = false;
}
// Google accounts manage these at Google. The Super Admin email stays fixed.
$("email-form").hidden = !usesPassword || token.claims.role === "superadmin";
$("pass-form").hidden = !usesPassword;
// After a confirmed email change, copy the new email to the profile
if (profile.email !== user.email) await updateDoc(ref, { email: user.email }).catch(function () {});

// Shrinks the picture to a small square so it fits in the free database
async function shrink(file) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 160, 160);
  return canvas.toDataURL("image/jpeg", 0.8);
}

$("photo").onchange = async function () {
  try {
    photo = await shrink($("photo").files[0]);
    $("preview").src = photo;
    $("preview").hidden = false;
  } catch (error) {
    $("msg").textContent = "This file is not a usable picture.";
  }
};

async function run(action, done) {
  try {
    await action();
    $("msg").textContent = done;
  } catch (error) {
    $("msg").textContent = error.code === "auth/invalid-credential" ? "Current password is wrong." : "Could not save (" + error.code + ").";
  }
  scrollTo(0, 0);
}

function confirmPassword(password) {
  return reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
}

$("basic").onsubmit = function (event) {
  event.preventDefault();
  run(async function () {
    const data = { name: $("name").value.trim() };
    if (photo) data.photoURL = photo;
    await updateDoc(ref, data);
    await updateProfile(user, { displayName: data.name });
    location.reload();
  }, "Saved.");
};

$("email-form").onsubmit = function (event) {
  event.preventDefault();
  run(async function () {
    await confirmPassword($("email-pass").value);
    await verifyBeforeUpdateEmail(user, $("new-email").value.trim());
    event.target.reset();
  }, "Open the link sent to the new email, then log in again with it.");
};

$("pass-form").onsubmit = function (event) {
  event.preventDefault();
  run(async function () {
    await confirmPassword($("old-pass").value);
    await updatePassword(user, $("new-pass").value);
    event.target.reset();
  }, "Password changed.");
};

$("panel").hidden = false;
$("msg").textContent = "";
