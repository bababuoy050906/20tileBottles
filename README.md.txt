# A Little Something for You ♡

A handmade birthday surprise website built with plain HTML, CSS, and
vanilla JavaScript.

No build tools, frameworks, or npm required.

## Run locally

1. Download or clone this repository.
2. Open the project folder.
3. Open `index.html` in a browser.

For a more reliable local experience, use VS Code with the Live Server
extension.

## Replace the baby photo

Open:

`assets/images/`

Replace `baby.svg` with your own photograph.

Supported formats:

- baby.jpg
- baby.jpeg
- baby.png
- baby.webp
- baby.svg

Keep the base filename `baby`.

## Replace the memory photos

Open:

`assets/photos/`

Replace the eight SVG placeholders with your photographs.

Keep the existing base filenames:

- photo-01
- photo-02
- photo-03
- photo-04
- photo-05
- photo-06
- photo-07
- photo-08

You can use JPG, JPEG, PNG, WebP, or SVG.

The image loader automatically checks extensions in this order:

JPG → JPEG → PNG → WebP → SVG

To add more photos:

1. Add another base name to the PHOTOS array in `js/main.js`.
2. Add the matching photo file to `assets/photos/`.
3. Add a matching figure and caption in the `photo-data` block in `index.html`.

The bottle automatically adjusts to the number of photos.

## Edit the birthday message

Open:

`index.html`

Edit the following sections:

- Envelope heading
- HAPPY BIRTHDAY title
- Letter greeting
- Letter paragraphs
- Sign-off
- Memories heading
- Memories subtitle
- Photo captions

Look for HTML comments beginning with `EDIT:`.

## Add your music

At the top of the body in `index.html`, find:

```javascript
const SONG_URL = "PASTE_SPOTIFY_OR_YOUTUBE_LINK_HERE";
const SONG_TITLE = "Song title";
const SONG_ARTIST = "Artist name";
```

Replace these values with your song information.

Supported links:

- Spotify track links
- YouTube watch links
- youtu.be links
- YouTube Music links

Spotify may only provide 30-second previews unless the
viewer is logged in. YouTube is generally more reliable for full songs.

## Deploy on GitHub Pages

1. Create a new repository on GitHub.
2. Name it `birthday-website` or another preferred name.
3. Upload all project files and folders.
4. Make sure `index.html` is in the repository root.
5. Commit and push your files to the `main` branch.
6. Open your repository on GitHub.
7. Go to **Settings**.
8. Select **Pages** in the sidebar.
9. Under **Build and deployment**, choose **Deploy from a branch**.
10. Select the `main` branch.
11. Select `/ (root)` as the folder.
12. Click **Save**.
13. Wait for GitHub Pages to publish your website.

Your website will be available at:

`https://YOUR-USERNAME.github.io/birthday-website/`

Replace `YOUR-USERNAME` with your GitHub username.

If you use a different repository name, update the URL accordingly.

## Notes

- Internet access is required for Google Fonts and CDN libraries.
- Music playback depends on the browser and the music provider.
- Device-motion access depends on browser permissions.
- Photos are loaded locally from the assets folders.
- The website is designed for mobile-first viewing and desktop screens.
