-- Reply lookups filter comments by parent_comment_id; without this index the
-- planner falls back to the post_id index and re-filters every reply page.
create index if not exists comments_parent_created_idx
  on public.comments (parent_comment_id, created_at)
  where status = 'visible' and parent_comment_id is not null;
