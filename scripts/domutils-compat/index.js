// Cheerio's selector engine still imports these type guards from domutils 3.
export * from 'domutils-v4'
export { isTag, isCDATA, isText, isComment, isDocument, hasChildren } from 'domhandler'
