import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { SearchQueryImpl } from '@/features/search/queries/impl/search.query';
import { SearchService } from '@/features/search/services/search.service';
import { SearchResultsResponse } from '@repo/contracts';

type searchData = SearchResultsResponse['data'];

@QueryHandler(SearchQueryImpl)
export class SearchHandler implements IQueryHandler<SearchQueryImpl> {
  constructor(private readonly searchService: SearchService) {}

  async execute(query: SearchQueryImpl): Promise<searchData> {
    return this.searchService.search(query.userId, query.searchQuery);
  }
}
