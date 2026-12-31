# The database's own image, so pg_dump always matches the server.
FROM supabase/postgres:15.14.1.178
USER root
# The image's tar drops the file types that Supabase Storage keeps in extended attributes.
RUN apk add --no-cache tar
COPY common.sh backup.sh restore.sh /backup/
ENTRYPOINT ["bash"]
CMD ["/backup/backup.sh"]
