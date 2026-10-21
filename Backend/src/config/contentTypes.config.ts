export const contentTypes = ['image', 'video', 'article', 'audio', 'pdf', 'youtube', 'instagram', 'facebook', 'tweet', 'x', 'chatgpt', 'gemini', 'perplexity', 'news', 'reddit', 'other'] as const 

//"as const" This matters especially for: z.enum(contentTypes)

/*without as const:

string[]
  ↓
"could contain any string"


with as const:

["image", "video", "article"]
  ↓
"these exact values"
*/
