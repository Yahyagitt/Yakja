export type Content = {
    link: string
    type: string
    title: string
    description?: string
    tags: string[]
}



export type CreateContentRequest = {
    link: string
    type: string
    title: string
    description?: string
    tags: string[]
    embedding: number[]
}


export type CreateContentResponse = {
    message: string
}


export type UpdateContent = {
    _id: string
    link: string
    type: string
    title: string
    description?: string
    tags: string[]
    version: number
    createdAt: string
    updatedAt: string
}


export type UpdateContentRequest = {
    link?: string
    type?: string
    title?: string
    description?: string
    tags?: string[]
    embedding?: number[]
    version: number
}

export type UpdateContentResponse = {
    message: string
    version: number
}