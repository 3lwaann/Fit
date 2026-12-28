// Tests for finding someone's photo in a copied page. All people are made up.
import { findPhotos, isProfilePhoto } from "./personPhoto";

const findPhotoUrl = (html: string, person: string) => findPhotos(html, person).url;

let failed = 0;
let passed = 0;
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}
const pic = (id: string, size = 100, kind = "displayphoto-shrink") => `https://media.licdn.com/dms/image/v2/${id}/profile-${kind}_${size}_${size}/0/1?e=1&v=beta&t=x`;
const img = (url: string, alt = "") => `<img width="40" src="${url.replace(/&/g, "&amp;")}" alt="${alt}">`;

const page = img(pic("me")) + img(pic("dana"), "Dana Li") + img(pic("dana", 400), "View Dana Li&#39;s profile") + img(pic("omar", 800), "Omar Khan");
eq("biggest one with their name", findPhotoUrl(page, "Dana Li"), pic("dana", 400));
eq("accents don't matter", findPhotoUrl(img(pic("j", 200), "José Ruiz"), "Jose Ruiz"), pic("j", 200));
eq("open-to-work frame", findPhotoUrl(img(pic("d", 200, "framedphoto-shrink"), "Dana Li, #OPEN_TO_WORK"), "Dana Li"), pic("d", 200, "framedphoto-shrink"));
eq("no names: the only big one", findPhotoUrl(img(pic("me")) + img(pic("dana", 400)) + img(pic("x")), "Dana Li"), pic("dana", 400));
eq("no names: two big ones is unsure", findPhotoUrl(img(pic("a", 400)) + img(pic("b", 400)), "Dana Li"), "");
eq("someone else's big photo is not used", findPhotoUrl(img(pic("omar", 400), "Omar Khan"), "Dana Li"), "");
eq("part of a longer name is not a match", findPhotoUrl(img(pic("x", 400), "Dana Lincoln"), "Dana Li"), "");
eq("same photo in two sizes is one photo", findPhotoUrl(img(pic("dana", 200)) + img(pic("dana", 400)), "Dana Li"), pic("dana", 400));
eq("a label without a name counts as none", findPhotoUrl(img(pic("me")) + img(pic("dana", 400), "Profile photo"), "Dana Li"), pic("dana", 400));
eq("middle name in the label", findPhotoUrl(img(pic("d", 100), "Dana M. Li"), "Dana Li"), pic("d"));
eq("unsure offers a choice, biggest first", findPhotos(img(pic("a", 100), "Omar Khan") + img(pic("b", 400)) + img(pic("c", 400)), "Dana Li"), { url: "", options: [pic("b", 400), pic("c", 400), pic("a")] });
eq("banners and other sites", findPhotoUrl(`<img src="https://media.licdn.com/dms/image/x/profile-displaybackgroundimage-shrink_400_400/0" alt="Dana Li"><img src="https://evil.com/profile-displayphoto_400_400" alt="Dana Li">`, "Dana Li"), "");
eq("no page copied", findPhotoUrl("", "Dana Li"), "");
eq("only LinkedIn's image server", ["http://media.licdn.com/profile-displayphoto", "https://media.licdn.com.evil.com/profile-displayphoto", "https://x@media.licdn.com/profile-displayphoto", "https://media.licdn.com:8080/profile-displayphoto", "https://media.licdn.com/dms/other", "nope", pic("ok")].map(isProfilePhoto), [false, false, false, false, false, false, true]);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
