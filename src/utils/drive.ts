// Accepts a Google Drive share link (or a bare file ID) and returns a direct
// image URL. Non-Drive URLs pass through unchanged.
//
// Handles every common way of copying a Drive file link:
//   https://drive.google.com/file/d/ID/view?usp=sharing   (Share -> Copy link)
//   https://drive.google.com/file/d/ID/view?usp=drive_link
//   https://drive.google.com/file/d/ID?usp=sharing
//   https://drive.google.com/file/u/1/d/ID/view           (signed in to 2+ accounts)
//   https://drive.google.com/open?id=ID
//   https://drive.google.com/uc?export=view&id=ID
//   ID on its own
// Folder links won't work — it has to be a link to the image file itself.
export function driveImage(url?: string, width = 1000): string {
  return driveImageSources(url, width)[0] ?? "";
}

// The Drive file ID from any of the link shapes above, or null if it isn't Drive
function driveFileId(value: string): string | null {
  // Drive file IDs are letters, digits, - and _
  const isGoogle = /^https?:\/\/(drive|docs)\.google\.com\//i.test(value);
  const id = isGoogle
    ? (value.match(/\/d\/([\w-]{10,})/)?.[1] ??
      value.match(/[?&]id=([\w-]{10,})/)?.[1])
    : value.match(/^([\w-]{25,})$/)?.[1];
  return id ?? null;
}

// Every URL worth trying for an image, best first. Drive has two separate
// image services; if one won't serve a file the other often will, so an <img>
// can move on to the next URL in its onError.
export function driveImageSources(url?: string, width = 1000): string[] {
  const value = url?.trim() ?? "";
  if (!value) return [];
  const id = driveFileId(value);
  return id
    ? [
        `https://drive.google.com/thumbnail?id=${id}&sz=w${width}`,
        `https://lh3.googleusercontent.com/d/${id}=w${width}`,
      ]
    : [value];
}