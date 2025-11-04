This is a [Next.js](https://nextjs.org) project with [Convex](https://convex.dev) database.

## Getting Started

### 1. Set up Convex

First, start the Convex development server:

```bash
npm run convex
```

This will:
- Prompt you to sign in to Convex (or create an account if you don't have one)
- Configure your project
- Create a `.env.local` file with your `CONVEX_URL`
- Watch and deploy your Convex backend

### 2. Run the Next.js dev server

In a new terminal, run:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### Project Structure

- `convex/schema.ts` - Define your database schema
- `convex/queries.ts` - Database queries
- `convex/mutations.ts` - Database mutations
- `app/page.tsx` - Example page using Convex queries and mutations

The example shows a simple message board with real-time updates powered by Convex.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
